#include "WebViewFactory.h"
#include "Globals.h"
#include "Navigator.h"
#include "ZoomHotkey.h"
#include "WebView/WebView2Backend.h"
#include "WebPolicy.h"
#include "EncodingList.h"
#include "UrlLauncher.h"
#include "Processors/ProcessorInterface.h"
#include "Processors/HtmlProcessor.h"

#include <windows.h>
#include <webview2.h>

#include <format>
#include <webview2environmentoptions.h>
#include <wrl.h>
#include <wil/com.h>
#include <mutex>
#include <regex>

using namespace Microsoft::WRL;

namespace
{
std::mutex g_viewCreateLock;

void SetColorProfile(const wil::com_ptr<ICoreWebView2>& webview)
{
	auto wv13 = webview.try_query<ICoreWebView2_13>();
	wil::com_ptr<ICoreWebView2Profile> profile;
	wv13->get_Profile(&profile);
	profile->put_PreferredColorScheme(gs_IsDarkMode ? COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK : COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT);
}

void DisableBrowserHotkeys(const wil::com_ptr<ICoreWebView2>& webview)
{
	wil::com_ptr<ICoreWebView2Settings> settings;
	webview->get_Settings(&settings);
	auto settings23 = settings.try_query<ICoreWebView2Settings3>();
	settings23->put_AreBrowserAcceleratorKeysEnabled(FALSE);
}

// What a viewed page may ask of the engine, whatever OfflineMode says
// (TCCalCardView's view refuses the same): no permission prompt (camera,
// microphone, location, notifications, ...) is ever shown, alert(),
// confirm() and prompt() show nothing (a page cannot block Total
// Commander with a loop of modal dialogs, nor ask for a password in one),
// forms are neither autofilled nor offered for saving passwords, a file
// dropped on the view is not opened by the engine, and a touchpad swipe
// does not navigate the engine's history, which Back and Forward never
// use (ViewHistory). The developer tools ("Inspect") are off: a viewer
// has no use for them, and they edit and run script in any page.
void RestrictPage(ICoreWebView2Controller* controller, const wil::com_ptr<ICoreWebView2>& webview)
{
	wil::com_ptr<ICoreWebView2Settings> settings;
	webview->get_Settings(&settings);
	settings->put_AreDefaultScriptDialogsEnabled(FALSE);
	settings->put_AreDevToolsEnabled(FALSE);
	if (auto settings4 = settings.try_query<ICoreWebView2Settings4>())
	{
		settings4->put_IsGeneralAutofillEnabled(FALSE);
		settings4->put_IsPasswordAutosaveEnabled(FALSE);
	}
	if (auto settings6 = settings.try_query<ICoreWebView2Settings6>())
		settings6->put_IsSwipeNavigationEnabled(FALSE);
	if (auto controller4 = wil::com_ptr<ICoreWebView2Controller>(controller).try_query<ICoreWebView2Controller4>())
		controller4->put_AllowExternalDrop(FALSE);

	EventRegistrationToken token;
	webview->add_PermissionRequested(Callback<ICoreWebView2PermissionRequestedEventHandler>(
		[](ICoreWebView2*, ICoreWebView2PermissionRequestedEventArgs* args) -> HRESULT
		{
			args->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);
			return S_OK;
		}).Get(), &token);
}

// Every download the engine starts (a page's script, a link, "Save image
// as" in the context menu) waits for the user: the lister window shows a
// "Save as" dialog (WM_WEBVIEW_DOWNLOAD, WebLister.cpp) and the download
// goes where the user says, or is cancelled. A page cannot put a file on
// the disk by itself. The request waits, with its deferral, in the view's
// backend, never in the message, which any program could post; the
// dialog runs outside this handler, as WebView2 asks of modal UI.
void InstallDownloadPrompt(const wil::com_ptr<ICoreWebView2>& webview, HWND hWnd)
{
	auto wv4 = webview.try_query<ICoreWebView2_4>();
	if (!wv4)
		return;
	EventRegistrationToken token;
	wv4->add_DownloadStarting(Callback<ICoreWebView2DownloadStartingEventHandler>(
		[hWnd](ICoreWebView2*, ICoreWebView2DownloadStartingEventArgs* args) -> HRESULT
		{
			auto it = gs_Views.find(static_cast<void*>(hWnd));
			auto* backend = it != gs_Views.end() ? dynamic_cast<WebView2Backend*>(it->second.get()) : nullptr;
			wil::com_ptr<ICoreWebView2Deferral> deferral;
			if (!backend || FAILED(args->GetDeferral(&deferral)))
			{
				args->put_Cancel(TRUE);
				return S_OK;
			}
			backend->AddPendingDownload({ args, deferral });
			PostMessage(hWnd, WM_WEBVIEW_DOWNLOAD, 0, 0);
			return S_OK;
		}).Get(), &token);
}

// [WebView] OfflineMode: when enabled, every request that does not resolve
// to plugin-local content is answered with an empty 403 before any network
// access (same observable behavior as master's [Chromium] OfflineMode).
// Requests to the virtual-host-mapped folders never fire this event
// (SetVirtualHostNameToFolderMapping bypasses it), so local documents and
// assets keep loading; the IsLocalUri host checks are kept anyway so the
// classification stays correct if a runtime ever starts reporting them.
void InstallOfflineMode(const wil::com_ptr<ICoreWebView2>& webview)
{
	if (!to_int(GlobalSettings()["WebView"]["OfflineMode"]))
		return;

	webview->AddWebResourceRequestedFilter(L"*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
	EventRegistrationToken token;
	// A web link the user clicks is not lost: it opens in the default
	// browser (IsLinkForDefaultBrowser says which ones).
	const bool linksToBrowser =
		OfflineLinksInBrowserEnabled(GlobalSettings()["WebView"]["OfflineLinksInBrowser"]);
	webview->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
		[](ICoreWebView2* sender, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT
		{
			wil::com_ptr<ICoreWebView2WebResourceRequest> request;
			wil::unique_cotaskmem_string uri;
			args->get_Request(&request);
			request->get_Uri(&uri);

			if (IsLocalUri(uri.get()))
				return S_OK;

			wil::com_ptr<ICoreWebView2_2> webview2;
			sender->QueryInterface(IID_PPV_ARGS(&webview2));
			wil::com_ptr<ICoreWebView2Environment> environment;
			webview2->get_Environment(&environment);

			wil::com_ptr<ICoreWebView2WebResourceResponse> response;
			environment->CreateWebResourceResponse(nullptr, 403, L"Blocked", L"", &response);
			args->put_Response(response.get());
			return S_OK;
		}).Get(), &token);

	// The request filter above covers this view only. Close the other ways
	// out (the engine-level switches are added in QueueConfigureWebView2):

	// Pop-ups (window.open, target=_blank) would open a separate browser
	// window that has none of these handlers.
	webview->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
		[linksToBrowser](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT
		{
			args->put_Handled(TRUE); // handled without a window = blocked
			wil::unique_cotaskmem_string uri;
			BOOL user = FALSE;
			if (linksToBrowser && SUCCEEDED(args->get_Uri(&uri)) && uri &&
			    SUCCEEDED(args->get_IsUserInitiated(&user)) &&
			    IsLinkForDefaultBrowser(uri.get(), user != FALSE, false))
				OpenInDefaultBrowser(uri.get());
			return S_OK;
		}).Get(), &token);

	// Navigations of the view and its frames to anything non-local are
	// stopped before they start, not answered with an error page.
	// A clicked web link (target=_self, or a frame's) is cancelled too,
	// and handed to the default browser.
	auto cancelRemote = [linksToBrowser](ICoreWebView2NavigationStartingEventArgs* args)
	{
		wil::unique_cotaskmem_string uri;
		if (SUCCEEDED(args->get_Uri(&uri)) && uri && IsLocalUri(uri.get()))
			return;
		args->put_Cancel(TRUE);
		BOOL user = FALSE, redirected = TRUE;
		if (linksToBrowser && uri && SUCCEEDED(args->get_IsUserInitiated(&user)) &&
		    SUCCEEDED(args->get_IsRedirected(&redirected)) &&
		    IsLinkForDefaultBrowser(uri.get(), user != FALSE, redirected != FALSE))
			OpenInDefaultBrowser(uri.get());
	};
	webview->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
		[cancelRemote](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT
		{
			cancelRemote(args);
			return S_OK;
		}).Get(), &token);
	webview->add_FrameNavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
		[cancelRemote](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT
		{
			cancelRemote(args);
			return S_OK;
		}).Get(), &token);

	// mailto:, ms-*: and other protocol handlers start other programs.
	if (auto wv18 = webview.try_query<ICoreWebView2_18>())
		wv18->add_LaunchingExternalUriScheme(Callback<ICoreWebView2LaunchingExternalUriSchemeEventHandler>(
			[](ICoreWebView2*, ICoreWebView2LaunchingExternalUriSchemeEventArgs* args) -> HRESULT
			{
				args->put_Cancel(TRUE);
				return S_OK;
			}).Get(), &token);

	// SmartScreen sends the URL of every navigation to Microsoft.
	wil::com_ptr<ICoreWebView2Settings> settings;
	webview->get_Settings(&settings);
	if (auto settings8 = settings.try_query<ICoreWebView2Settings8>())
		settings8->put_IsReputationCheckingRequired(FALSE);
}

// A clicked link to a file in the document's folder is cancelled and
// handled by the lister window (WM_WEBVIEW_LINKED_FILE, WebLister.cpp),
// a web page's too, so that every file the view shows has been opened by
// the plugin and Back can open it again (ViewHistory.h); only a link
// within the page on display (#anchor) is left to the engine. The
// plugin's own viewer opens it if one takes it (PDF, Markdown, ...), otherwise the window
// shows the file's shell menu with "Show in Total Commander" on top, or
// says that the file is missing. Only clicks count (IsUserInitiated, not a
// redirect), so a document cannot raise the menu by itself, and the file
// must lie below the served folder (ResolveServedFile). Nothing is run
// until the user picks a command in the menu.
void InstallLinkedFileMenu(const wil::com_ptr<ICoreWebView2>& webview, HWND hWnd)
{
	// True when the click was taken over (the caller cancels the engine's
	// own handling).
	auto takeOver = [hWnd](const wchar_t* uri, BOOL user, BOOL redirected, ICoreWebView2* sender) -> bool
	{
		if (!uri || !user || redirected)
			return false;
		auto it = gs_Views.find(static_cast<void*>(hWnd));
		if (it == gs_Views.end())
			return false;
		auto* backend = dynamic_cast<WebView2Backend*>(it->second.get());
		std::filesystem::path path;
		if (!backend || !backend->ResolveServedFile(uri, path))
			return false;
		std::error_code ec;
		const bool folder = std::filesystem::is_directory(ForFileApi(path), ec);
		// The page on display, at another anchor: the engine's, and an
		// entry of its own history (window.__evStep goes back to it).
		if (!folder && IsPageLink(path.extension()) && sender)
		{
			wil::unique_cotaskmem_string source;
			const std::wstring_view target(uri);
			if (SUCCEEDED(sender->get_Source(&source)) && source)
			{
				const std::wstring_view shown(source.get());
				if (target.substr(0, target.find(L'#')) == shown.substr(0, shown.find(L'#')))
					return false;
			}
		}
		// The plugin's own Navigate() (OtherProcessor's PDF view, also the
		// one a linked PDF gets below): WebView2 counts it as user
		// initiated, and taking it over would cancel it again and again.
		if (backend->TakeHostNavigation(path))
			return false;
		backend->SetLinkedFile(path, LinkFragment(uri));
		PostMessage(hWnd, WM_WEBVIEW_LINKED_FILE, 0, 0);
		return true;
	};
	auto onNavigation = [takeOver](ICoreWebView2* sender, ICoreWebView2NavigationStartingEventArgs* args)
	{
		wil::unique_cotaskmem_string uri;
		BOOL user = FALSE, redirected = TRUE;
		if (SUCCEEDED(args->get_Uri(&uri)) && SUCCEEDED(args->get_IsUserInitiated(&user)) &&
		    SUCCEEDED(args->get_IsRedirected(&redirected)) && takeOver(uri.get(), user, redirected, sender))
			args->put_Cancel(TRUE);
	};
	EventRegistrationToken token;
	// The view's own navigations only, not its frames': the PDF viewer
	// loads the PDF again in a frame of its own, a navigation WebView2
	// reports as user initiated, and taking that over left a blank page.
	webview->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
		[onNavigation](ICoreWebView2* sender, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT
		{
			onNavigation(sender, args);
			return S_OK;
		}).Get(), &token);
	// target=_blank: no new window for these either.
	webview->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
		[takeOver](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT
		{
			wil::unique_cotaskmem_string uri;
			BOOL user = FALSE;
			// No new window, so no page of its own: never the engine's.
			if (SUCCEEDED(args->get_Uri(&uri)) && SUCCEEDED(args->get_IsUserInitiated(&user)) &&
			    takeOver(uri.get(), user, FALSE, nullptr))
				args->put_Handled(TRUE);
			return S_OK;
		}).Get(), &token);
}

void AddApplyStyleScript(const wil::com_ptr<ICoreWebView2>& webview)
{
	// Registered once per view, so the mode is read when each document is
	// created: the profile's colour scheme follows Total Commander's dark
	// mode (SetPreferredDarkMode), and a page opened after a switch (next
	// file, a link) gets that mode's stylesheet. Same files as
	// HtmlProcessor::themeStylesheets.
	const auto sheets = HtmlProcessor::htmlStylesheets();

	webview->AddScriptToExecuteOnDocumentCreated(std::format(LR"(
							window.addEventListener('DOMContentLoaded', () => {{
							// HTML views render embedded (about:blank with a
							// spliced <base href>) or at evh:// on Windows, so
							// the local.example origin surfaces in either
							// window.location.href or document.baseURI. Gate on
							// the host name alone (matches http:// and evh://).
							if ((window.location.href + ' ' + document.baseURI).toLowerCase().indexOf('local.example') === -1) return;
							if (!document.getElementById('ev-html-style-link')) {{
							const link = document.createElement('link');
							link.id = 'ev-html-style-link';
							link.rel = 'stylesheet';
							link.href = window.matchMedia('(prefers-color-scheme: dark)').matches ? {1} : {0};
							(document.head || document.documentElement).appendChild(link);}}
							}});)", JsStringLiteral(sheets.first), JsStringLiteral(sheets.second)).c_str(), nullptr);
}

// Back and forward, page side (see ViewHistory.h for the whole picture),
// in every document:
//   - window.__evStep(dir): a step in the page's own history, true when
//     there was one: the loaders' (history.js: anchors, Markdown and RST
//     files rendered in place), else an engine entry of this same
//     document (an HTML page's #anchor). The host asks it first.
//   - window.__evPlace(): "<scrollY>|<encoded address>" of what is shown,
//     for the host to come back to (ParsePlaceReport).
//   - the mouse's back and forward buttons (mouseup 3 and 4): the page's
//     step, else CMD_HISTORY for the host. preventDefault keeps the
//     engine from going back in its own history, whose other documents
//     the host's state no longer matches.
// A page can redefine these; that only changes its own back and forward.
void AddHistoryScript(const wil::com_ptr<ICoreWebView2>& webview)
{
	webview->AddScriptToExecuteOnDocumentCreated(LR"(
		window.__evHostHistory = true;
		window.__evStep = function (dir) {
			if (window.evHistory && window.evHistory.step(dir)) return true;
			try {
				const nav = window.navigation, cur = nav && nav.currentEntry;
				const to = cur && nav.entries()[cur.index + dir];
				if (to && to.sameDocument) { nav.traverseTo(to.key); return true; }
			} catch (e) {}
			return false;
		};
		window.__evPlace = function () {
			let href = (window.evHistory && window.evHistory.href()) || window.location.href;
			try { href = new URL(href).href; } catch (e) {} // percent-encoded: ASCII
			return Math.max(0, Math.round(window.scrollY || 0)) + '|' + encodeURIComponent(href);
		};
		window.addEventListener('mouseup', event => {
			if (event.button !== 3 && event.button !== 4) return;
			event.preventDefault();
			const dir = event.button === 3 ? -1 : 1;
			if (!window.__evStep(dir))
				window.chrome.webview.postMessage('CMD_HISTORY|' + (dir < 0 ? 'back' : 'forward'));
		});)", nullptr);
}

// Manual encoding selection (EdgeViewer issue #66): extends the engine's BUILT-IN
// right-click menu with an "Encoding" submenu instead of replacing it
// with a DOM overlay (user-requested pivot; the old DOM menu also died
// after the first forced rewrite). The submenu SHALL only appear on
// views that can re-decode their bytes (HTML/MHT per
// supportsEncodingOverride) — the context-menu hook itself now runs on
// EVERY view so the "Send link to VirusTotal" item below can reach all
// of them, and the Encoding submenu is gated inside by the per-view
// capability flag (WebView2Backend::SetEncodingOverrideSupported during
// OpenIn). Picks dispatch HOST-SIDE to the backend's
// ApplyCharsetOverride: the backend re-splices <meta charset> into its
// cached pristine HTML bytes and re-renders a fresh embedded document
// (HTML views), or forwards the tag to the MHT loader's own page-side
// executor - no fetch(), no JS->host round-trip.
//
// SDK note: put_Handled(true) makes WebView2 show the modified default
// menu itself; per-item picks arrive through add_CustomItemSelected.
// (This SDK revision exposes add_ContextMenuRequested on _11 and item
// creation on ICoreWebView2Environment9.)
// Provisional HTML charset auto-detection:
// injects a bootstrap that sets the asset host and loads autodetect.js /
// jschardet.js. The glue itself guards on __evRawFileBytesB64 (HTML-
// only) and on _evAutoDetectDone, so it is a harmless no-op on non-HTML
// views and never re-fires. It never mutates the live DOM; it reports a
// CMD_AUTO_ENCODING message the host turns into a provisional re-decode.
void AddAutoDetectScript(const wil::com_ptr<ICoreWebView2>& webview)
{
	// [HTML] ForceDetectEncoding: when set, the glue skips the "declared
	// encoding is authoritative" gate so a WRONG declared charset gets
	// corrected (the engine-agreement gate still prevents touching genuine
	// files). Threaded into the page via window.__evForceDetect.
	const bool forceDetect = to_int(GlobalSettings()["HTML"]["ForceDetectEncoding"]) != 0;

	webview->AddScriptToExecuteOnDocumentCreated(std::format(LR"(
		window.addEventListener('DOMContentLoaded', () => {{
			if (window.__evAssetBase || !window.__evRawFileBytesB64) return;
			window.__evAssetBase = 'http://assets.example'; // virtual host to plugin assets
			window.__evForceDetect = {0};
			const s = document.createElement('script');
			s.src = window.__evAssetBase + '/charset/autodetect.js';
			(document.head || document.documentElement).appendChild(s);
		}});)", forceDetect ? L"true" : L"false").c_str(), nullptr);
}

// Extends the engine's BUILT-IN right-click menu on every view:
//   - "Send link to VirusTotal" — a command item shown only when the
//     user right-clicks a WEB link (http/https, IsScannableWebLink).
//     Selecting it opens the VirusTotal URL-analysis page in the OS
//     default browser.
//   - "Encoding" submenu — per-view, gated on the current view's
//     encoding-override capability (HTML/MHT only).
// The hook is registered unconditionally (QueueConfigureWebView2), so
// the link-scoped item reaches all processor views; the Encoding
// submenu is gated inside by SupportsEncodingOverride().
void AddNativeContextMenu(const wil::com_ptr<ICoreWebView2>& webview, HWND hWnd)
{
	auto wv11 = webview.try_query<ICoreWebView2_11>();
	if (!wv11)
		return;

	wil::com_ptr<ICoreWebView2_2> wv2 = webview.try_query<ICoreWebView2_2>();
	if (!wv2)
		return;

	wil::com_ptr<ICoreWebView2Environment> environment;
	wv2->get_Environment(&environment);
	auto env9 = environment.try_query<ICoreWebView2Environment9>();
	if (!env9)
		return;

	EventRegistrationToken token;
	wv11->add_ContextMenuRequested(Callback<ICoreWebView2ContextMenuRequestedEventHandler>(
		[env9, hWnd](ICoreWebView2*, ICoreWebView2ContextMenuRequestedEventArgs* args) -> HRESULT
		{
			wil::com_ptr<ICoreWebView2ContextMenuItemCollection> items;
			args->get_MenuItems(&items);

			UINT32 count = 0;
			items->get_Count(&count);

			// Right-clicked link (if any) + the per-view capability flag,
			// resolved once for both menu extensions.
			std::wstring linkUri;
			bool encodingSupported = false;
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
			{
				// The SDK reports link context through the ContextMenuTarget
				// sub-interface; absent (non-link) right-clicks have no URI.
				wil::com_ptr<ICoreWebView2ContextMenuTarget> target;
				if (SUCCEEDED(args->get_ContextMenuTarget(&target)))
				{
					BOOL hasLink = FALSE;
					wil::unique_cotaskmem_string uri;
					if (SUCCEEDED(target->get_HasLinkUri(&hasLink)) && hasLink &&
					    SUCCEEDED(target->get_LinkUri(&uri)) && uri != nullptr)
						linkUri = uri.get();
				}
				encodingSupported = it->second->SupportsEncodingOverride();
			}

			// "Send link to VirusTotal": only for scannable web links, on
			// every processor view. Launches the default browser; the view
			// itself never navigates.
			if (IsScannableWebLink(linkUri))
			{
				wil::com_ptr<ICoreWebView2ContextMenuItem> separator;
				env9->CreateContextMenuItem(nullptr, nullptr,
					COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR, &separator);
				items->InsertValueAtIndex(count++, separator.get());

				const std::wstring link = linkUri;
				wil::com_ptr<ICoreWebView2ContextMenuItem> vtItem;
				env9->CreateContextMenuItem(L"Send link to VirusTotal", nullptr,
					COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND, &vtItem);
				EventRegistrationToken vtToken;
				vtItem->add_CustomItemSelected(Callback<ICoreWebView2CustomItemSelectedEventHandler>(
					[link](ICoreWebView2ContextMenuItem*, IUnknown*) -> HRESULT
					{
						OpenInDefaultBrowser(BuildVirusTotalUrl(link));
						return S_OK;
					}).Get(), &vtToken);
				items->InsertValueAtIndex(count++, vtItem.get());
			}

			// "Encoding" submenu — HTML/MHT views only (per-view gate).
			if (!encodingSupported)
				return S_OK;

			wil::com_ptr<ICoreWebView2ContextMenuItem> separator;
			env9->CreateContextMenuItem(nullptr, nullptr,
				COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR, &separator);
			items->InsertValueAtIndex(count++, separator.get());

			wil::com_ptr<ICoreWebView2ContextMenuItem> submenu;
			env9->CreateContextMenuItem(L"Encoding", nullptr,
				COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SUBMENU, &submenu);
			wil::com_ptr<ICoreWebView2ContextMenuItemCollection> children;
			submenu->get_Children(&children);

			// Active encoding for the current view ("" = auto-detect),
			// used to check the matching radio item.
			std::wstring activeTag, autoSuggestedTag;
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
			{
				activeTag = it->second->GetActiveEncodingTag();
				autoSuggestedTag = it->second->GetAutoSuggestedTag();
			}

			UINT32 index = 0;
			for (const auto& entry : EncodingList::kItems)
			{
				// When auto-detection provisionally applied an encoding, show
				// it on the (checked) Auto-detect entry: "Auto: windows-1251".
				std::wstring display;
				if (entry.tag[0] == L'\0' && !autoSuggestedTag.empty())
					display = L"Auto: " + autoSuggestedTag;
				else
					display = entry.display;

				wil::com_ptr<ICoreWebView2ContextMenuItem> item;
				env9->CreateContextMenuItem(display.c_str(), nullptr,
					COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_RADIO, &item);
				item->put_IsChecked(entry.tag == activeTag);

				// Capture the tag (empty = Auto-detect). The pick resolves
				// the lister's backend by HWND and asks it to re-render
				// from its pristine byte cache.
				const std::wstring tag = entry.tag;
				EventRegistrationToken selectedToken;
				item->add_CustomItemSelected(Callback<ICoreWebView2CustomItemSelectedEventHandler>(
					[hWnd, tag](ICoreWebView2ContextMenuItem*, IUnknown*) -> HRESULT
					{
						if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
							it->second->ApplyCharsetOverride(tag);
						return S_OK;
					}).Get(), &selectedToken);

				children->InsertValueAtIndex(index++, item.get());
			}
			items->InsertValueAtIndex(count, submenu.get());

			return S_OK;
		}).Get(), &token);
}
bool ZoomHotkeyHandled(ICoreWebView2Controller* ctrl, UINT key)
{
	bool ctrlHeld = (GetKeyState(VK_CONTROL) & 0x8000) != 0;
	double currentZoom;
	ctrl->get_ZoomFactor(&currentZoom);
	double newZoom;
	if (::ZoomHotkeyHandled(key, ctrlHeld, currentZoom, newZoom))
	{
		if (newZoom != currentZoom)
			ctrl->put_ZoomFactor(newZoom);
		return true;
	}
	return false;
}

void AddAccleratorKeyHandler(ICoreWebView2Controller* controller, HWND hWnd)
{
	EventRegistrationToken token;
	controller->add_AcceleratorKeyPressed(Callback<ICoreWebView2AcceleratorKeyPressedEventHandler>(
		[=](ICoreWebView2Controller* sender, ICoreWebView2AcceleratorKeyPressedEventArgs* args)
		{
			COREWEBVIEW2_KEY_EVENT_KIND kind;
			args->get_KeyEventKind(&kind);
			UINT key = 0;
			args->get_VirtualKey(&key);
			// Back and forward (WM_WEBVIEW_HISTORY): Alt+Left / Alt+Right,
			// which the engine's own accelerators no longer handle
			// (DisableBrowserHotkeys), and a keyboard's Browser keys.
			const bool alt = kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN &&
				(key == VK_LEFT || key == VK_RIGHT) &&
				GetKeyState(VK_CONTROL) >= 0 && GetKeyState(VK_SHIFT) >= 0;
			const bool browserKey = kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN &&
				(key == VK_BROWSER_BACK || key == VK_BROWSER_FORWARD);
			if (alt || browserKey)
			{
				args->put_Handled(TRUE);
				COREWEBVIEW2_PHYSICAL_KEY_STATUS status{};
				args->get_PhysicalKeyStatus(&status);
				if (!status.WasKeyDown) // not the key's auto-repeat
					PostMessage(hWnd, WM_WEBVIEW_HISTORY, key == VK_RIGHT || key == VK_BROWSER_FORWARD ? 1 : 0, 0);
				return S_OK;
			}
			if (kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN)
			{
				// NOTE: Tab is deliberately NOT
				// handled here. WebView2 never fires AcceleratorKeyPressed
				// for focus-navigation keys (confirmed via debug logging —
				// Tab reaches the page with no host event), so a
				// put_Handled branch would be dead code. Quick-view Tab
				// forwarding is done page-side in the document keydown
				// bridge below (window.__evTabForward + CMD_TAB).
				if (ZoomHotkeyHandled(controller, key))
					;
				else
					PostMessage(hWnd, WM_WEBVIEW_KEYDOWN, key, 0);
			}
			return S_OK;
		}).Get(), &token);
}

void HandleSaveAttachment(ICoreWebView2* webview, HWND hWnd, const std::vector<std::wstring>& tokens);
void HandleSaveAllAttachments(ICoreWebView2* webview, HWND hWnd, const std::vector<std::wstring>& tokens);

void ForwardTabToParent(HWND hWnd)
{
	// Quick-view Tab forwarding: the page already
	// called preventDefault, so in-page navigation is suppressed. A posted
	// WM_KEYDOWN is NOT enough here — TC ignores synthetic key messages for
	// Tab (verified live: Tab did nothing) — so focus is moved out of the
	// Chromium child synchronously and a genuine Tab press is injected for
	// TC's own message loop to navigate exactly like a physical key. Moving
	// focus first also guarantees the injected input can never be seen by
	// the page, so no feedback loop is possible. A small time guard covers
	// the pathological case (focus could not be moved AND navigation did not
	// consume the input) plus held-key auto-repeat.
	static DWORD s_lastForwardTick = 0;
	const DWORD now = GetTickCount();
	if (now - s_lastForwardTick < 300)
		return; // in-flight echo or held-key repeat: eat it
	s_lastForwardTick = now;

	if (HWND parent = GetParent(hWnd))
		if (SetFocus(parent) == nullptr)
			SetFocus(hWnd); // best effort: get focus out of the Chromium child

	INPUT inputs[2] = {};
	inputs[0].type = INPUT_KEYBOARD;
	inputs[0].ki.wVk = VK_TAB;
	inputs[0].ki.wScan = static_cast<WORD>(MapVirtualKeyW(VK_TAB, MAPVK_VK_TO_VSC));
	inputs[1] = inputs[0];
	inputs[1].ki.dwFlags = KEYEVENTF_KEYUP;
	SendInput(2, inputs, sizeof(INPUT));
}

void ParseAndPostMessage(ICoreWebView2Controller* controller, ICoreWebView2* webview, HWND hWnd,
                         const wil::unique_cotaskmem_string& message, const std::wstring& source)
{
	// Any document can post here, including the viewed HTML file and
	// whatever a document injects into a loader page: the message is
	// untrusted input. Privileged commands need the view's grant and a
	// loader document as sender (IsHostCommandAllowed, WebPolicy.h).
	if (message == nullptr)
		return;
	// Split on '|' by hand: std::wregex takes seconds over the megabytes of
	// an attachment save. A trailing empty token is dropped, as
	// std::wsregex_token_iterator did.
	const std::wstring_view message_view(message.get());
	std::vector<std::wstring> tokens;
	for (size_t pos = 0;;)
	{
		const size_t bar = message_view.find(L'|', pos);
		tokens.emplace_back(message_view.substr(pos, bar == std::wstring_view::npos ? std::wstring_view::npos : bar - pos));
		if (bar == std::wstring_view::npos)
			break;
		pos = bar + 1;
	}
	if (tokens.size() > 1 && tokens.back().empty())
		tokens.pop_back();

	if (tokens.size() > 1)
	{
		unsigned granted = HostCommand::None;
		if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
			granted = it->second->GetHostCommands();
		if (!IsHostCommandAllowed(tokens[0], source, granted))
			return;

		// NOTE: every message carries a non-empty payload after the '|'.
		// std::regex_token_iterator does not emit a trailing empty token, so
		// a bare "CMD_X|" would collapse to one token and be dropped here.
		if (tokens[0] == L"CMD_KEY")
		{
			if (const auto key = ParseBridgeInt(tokens[1]))
				PostMessage(hWnd, WM_WEBVIEW_JS_KEYDOWN, *key, 0);
		}
		else if (tokens[0] == L"CMD_HISTORY")
		{
			// The mouse's back or forward button where the page had nothing
			// to go back to itself (AddHistoryScript). Any document can send
			// it: it only moves through files this view has shown.
			if (tokens[1] == L"back" || tokens[1] == L"forward")
				PostMessage(hWnd, WM_WEBVIEW_HISTORY, tokens[1] == L"forward" ? 1 : 0, 1);
		}
		else if (tokens[0] == L"CMD_TAB")
			// Quick-view Tab bridge (see the document keydown script): the
			// page already called preventDefault, so in-page navigation is
			// suppressed; inject a genuine Tab press for TC's own loop
			// (a posted WM_KEYDOWN is ignored by TC for Tab).
			ForwardTabToParent(hWnd);
		else if (tokens[0] == L"CMD_MENU")
		{
			// Only an entry of the folder on display: a page-chosen path
			// (e.g. \\host\share\x) would make the shell contact that host.
			std::filesystem::path folder;
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
				folder = it->second->GetCurrentFileDirectory();
			if (!IsDirectChildOf(folder, tokens[1]))
				return;
			COPYDATASTRUCT cds{};
			cds.dwData = CMD_MENU;
			cds.cbData = (DWORD)((tokens[1].length() + 1) * sizeof(wchar_t));
			cds.lpData = (PVOID)tokens[1].c_str();
			SendMessage(hWnd, WM_COPYDATA, (WPARAM)hWnd, (LPARAM)&cds);
		}
		else if (tokens[0] == L"CMD_FILEMENU")
			// Posted: the menu runs a message loop of its own.
			PostMessage(hWnd, WM_WEBVIEW_FILE_MENU, 0, 0);
		else if (tokens[0] == L"CMD_ZOOM")
		{
			if (const auto zoom = ParseBridgeDouble(tokens[1]); zoom && *zoom > 0.0)
				controller->put_ZoomFactor(*zoom);
		}
		else if (tokens[0] == L"CMD_SAVE")
			HandleSaveAttachment(webview, hWnd, tokens);
		else if (tokens[0] == L"CMD_SAVEALL")
			HandleSaveAllAttachments(webview, hWnd, tokens);
		else if (tokens[0] == L"CMD_AUTO_ENCODING")
		{
			// Provisional HTML charset auto-detection: the page suggests a
			// code page; the host applies it if allowed (never overrides a
			// user's manual pick). Resolve the backend by this lister's HWND.
			if (!IsCharsetLabel(tokens[1]))
				return;
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
				it->second->ApplyAutoDetectedEncoding(tokens[1]);
		}
		else if (tokens[0] == L"CMD_AUTO_ENCODING_REPORT")
		{
			// Engine already decoded with the detected code page (data as-is,
			// or a genuine declared charset); record the tag so the Encoding
			// submenu shows "Auto: <codepage>" without re-rendering anything.
			if (!IsCharsetLabel(tokens[1]))
				return;
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
				it->second->ReportAutoDetectedEncoding(tokens[1]);
		}
		else if (tokens[0] == L"CMD_ENCODING_APPLY_FAILED")
		{
			// A loader's page-side re-decode (MHT's window.__evEncodingApply)
			// could not apply the user's chosen code page. Hand the view back
			// to auto-detection (clear the checked entry, re-arm the latches);
			// the loader re-runs detection to restore the "Auto: <tag>" hint.
			if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
				it->second->OnEncodingApplyFailed();
		}
		else if (tokens[0] == L"CMD_READFILE")
		{
			// Issue #86 (Option B): page-side fetch of an evh:// URL from a
			// loader on a network share, where XHR from the opaque
			// NavigateToString origin cannot reach the custom scheme. The
			// host reads the file (same mapping + containment as the evh://
			// scheme handler) and replies with window.__evHostReadDone.
			// tokens[1] = request id, tokens[2] = evh:// URL.
			if (tokens.size() >= 3)
				if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
					it->second->ServeHostFileRead(tokens[1], tokens[2]);
		}
	}
}

//------------------------------------------------------------------------
// Where the folder picker of an attachment save starts: the viewed EML
// file's folder; empty when unknown.
std::wstring DefaultSaveFolder(HWND hWnd)
{
	if (auto it = gs_Views.find(static_cast<void*>(hWnd)); it != gs_Views.end())
		return it->second->GetCurrentFileDirectory().wstring();
	return {};
}

//------------------------------------------------------------------------
// Save an EML attachment on Windows. Message format (already split on
// '|' by ParseAndPostMessage): tokens[1] = sanitized filename,
// tokens[2] = URL-safe base64 attachment bytes. Runs the native folder
// picker, writes the decoded bytes, and reports the result back to the
// loader's `window.__emlSaveResult` callback via ExecuteScript.
void HandleSaveAttachment(ICoreWebView2* webview, HWND hWnd, const std::vector<std::wstring>& tokens)
{
	auto reply = [&](const std::wstring& status, const std::wstring& message)
	{
		std::wstring script = BuildSaveResultScript(status, message);
		webview->ExecuteScript(script.c_str(), nullptr);
	};

	if (tokens.size() < 3)
	{
		reply(L"error", L"Malformed save request.");
		return;
	}

	std::string b64 = to_utf8(tokens[2]);
	std::vector<uint8_t> bytes = DecodeBase64UrlSafe(b64);
	if (bytes.empty())
	{
		reply(L"error", L"Attachment payload is empty or corrupt.");
		return;
	}

	std::wstring folder = PickFolder(hWnd, DefaultSaveFolder(hWnd));
	if (folder.empty())
	{
		reply(L"cancel", L"");
		return;
	}

	if (const auto target = SaveAttachmentToFolder(folder, tokens[1], bytes))
		reply(L"ok", L"Saved to " + target->wstring());
	else
		reply(L"error", L"Could not write the attachment to the chosen folder.");
}

//------------------------------------------------------------------------
// Save every attachment of an e-mail into one folder, picked once.
// Message format: CMD_SAVEALL|name1|base64-1|name2|base64-2|... (names
// sanitized by the loader, base64 URL-safe as for CMD_SAVE). Each file
// goes through SaveAttachmentToFolder, so an existing file is never
// replaced ("name (2).ext") and each is marked as from the internet.
void HandleSaveAllAttachments(ICoreWebView2* webview, HWND hWnd, const std::vector<std::wstring>& tokens)
{
	auto reply = [&](const std::wstring& status, const std::wstring& message)
	{
		webview->ExecuteScript(BuildSaveResultScript(status, message).c_str(), nullptr);
	};

	if (tokens.size() < 3 || tokens.size() % 2 == 0)
	{
		reply(L"error", L"Malformed save request.");
		return;
	}
	// Decoded before the folder is asked for: a corrupt attachment is
	// reported, not half of them written.
	std::vector<std::pair<std::wstring, std::vector<uint8_t>>> files;
	for (size_t i = 1; i + 1 < tokens.size(); i += 2)
	{
		auto bytes = DecodeBase64UrlSafe(to_utf8(tokens[i + 1]));
		if (bytes.empty())
		{
			reply(L"error", L"Attachment " + tokens[i] + L" is empty or corrupt; nothing was saved.");
			return;
		}
		files.emplace_back(tokens[i], std::move(bytes));
	}

	const std::wstring folder = PickFolder(hWnd, DefaultSaveFolder(hWnd));
	if (folder.empty())
	{
		reply(L"cancel", L"");
		return;
	}

	size_t saved = 0;
	std::wstring failed;
	for (auto& [name, bytes] : files)
	{
		if (SaveAttachmentToFolder(folder, name, bytes))
			++saved;
		else
			failed += (failed.empty() ? L"" : L", ") + name;
	}
	if (failed.empty())
		reply(L"ok", std::format(L"Saved {} attachments to {}", saved, folder));
	else
		reply(L"error", std::format(L"Saved {} of {} attachments to {}; could not write: {}",
			saved, files.size(), folder, failed));
}

// Where the browser processes start. Every process inherits its parent's
// current directory, and Total Commander keeps its own on the active
// panel's folder - the folder of the viewed file. WebView2 starts the
// browser process inside CreateCoreWebView2EnvironmentWithOptions, and
// the browser starts the sandboxed renderers, so all of them would work
// in that folder for as long as Total Commander runs: on a NAS share
// mapped as a drive or a path beyond MAX_PATH a restricted-token process
// may be unable to use it at all (blank view), a removable drive cannot
// be ejected, and the folder is on the browser's DLL search path.
// So the environment is created from the system folder (local, short,
// writable only by administrators), and Total Commander's own directory
// is restored as soon as the creation completes.
namespace
{
std::wstring CurrentDirectory()
{
	const DWORD n = GetCurrentDirectoryW(0, nullptr);
	if (n == 0)
		return {};
	std::wstring dir(n, L'\0');
	const DWORD got = GetCurrentDirectoryW(n, dir.data());
	dir.resize(got < n ? got : 0);
	return dir;
}

std::wstring g_savedDirectory;  // Total Commander's, while the browser starts
std::wstring g_launchDirectory; // the one set for the browser

void EnterLaunchDirectory()
{
	if (!g_launchDirectory.empty())
		return; // a creation is already in flight; its bracket covers this one
	wchar_t system[MAX_PATH] = {};
	const UINT n = GetSystemDirectoryW(system, MAX_PATH);
	if (n == 0 || n >= MAX_PATH)
		return;
	std::wstring saved = CurrentDirectory();
	if (saved.empty() || !SetCurrentDirectoryW(system))
		return;
	g_savedDirectory = std::move(saved);
	g_launchDirectory = system;
}

void LeaveLaunchDirectory()
{
	if (g_launchDirectory.empty())
		return;
	// Total Commander may have changed folder meanwhile (the creation
	// completes from its message loop); then its new choice stays.
	if (_wcsicmp(CurrentDirectory().c_str(), g_launchDirectory.c_str()) == 0)
		SetCurrentDirectoryW(g_savedDirectory.c_str());
	g_savedDirectory.clear();
	g_launchDirectory.clear();
}
}

// Configure the WebView2 environment + controller for `hWnd`. The
// function returns the synchronous HRESULT of the async
// `CreateCoreWebView2EnvironmentWithOptions` call; the actual init
// completes in the nested callbacks. On async failure the callbacks
// destroy the HWND so TC doesn't keep an uninitialized lister window.
// forceShow: the user picked the plugin by hand (lcp_forceshow); the
// initial navigation runs in a callback after ListLoadW has returned, so
// it must restore that state to find the same processor.
HRESULT QueueConfigureWebView2(HWND hWnd, const std::wstring& fileToLoad, const ProcessorInterface* processor,
                               bool forceShow)
{
	auto userDirFinal = BrowserUserDataFolder(ExpandEnv(to_utf16(GlobalSettings()["WebView"]["UserDir"])),
	                                         GetModulePath()).wstring();

	// CleanupOnExit: a profile left by an earlier session (its browser was
	// still running when the plugin unloaded) goes before this session's
	// first view; one another Total Commander instance uses is kept.
	static bool profileChecked = false;
	if (!profileChecked)
	{
		profileChecked = true;
		if (CleanupOnExitEnabled(GlobalSettings()["WebView"]["CleanupOnExit"]))
			RemoveBrowserProfile(userDirFinal);
	}

	// [WebView] Switches: engine command-line flags forwarded verbatim as
	// AdditionalBrowserArguments (restores master's [Chromium] Switches).
	// The switches are plain ASCII, so this wstring conversion is acceptable.
	auto switches = GlobalSettings()["WebView"]["Switches"];
	std::wstring browserArgs(std::begin(switches), std::end(switches));
	// OfflineMode also has to stop what never reaches WebResourceRequested
	// (DNS prefetch, WebSocket, WebRTC); see OfflineBrowserArguments.
	if (to_int(GlobalSettings()["WebView"]["OfflineMode"]))
		browserArgs = OfflineBrowserArguments() + (browserArgs.empty() ? L"" : L" " + browserArgs);
	auto options = Make<CoreWebView2EnvironmentOptions>();
	options->put_AdditionalBrowserArguments(browserArgs.c_str());
	// A crash dump holds the page's memory, the viewed document included:
	// it stays in the profile folder instead of going to Microsoft through
	// Windows Error Reporting.
	options->put_IsCustomCrashReportingEnabled(TRUE);

	// Register the private "evh://" custom scheme used to serve ForcedHtmlExt
	// files (.xml/.xhtml) in place as text/html via WebResourceRequested (the
	// local.example virtual host would serve them with their raw MIME and,
	// unlike a custom scheme, never fires WebResourceRequested).
	auto schemeReg = Make<CoreWebView2CustomSchemeRegistration>(L"evh");
	schemeReg->put_HasAuthorityComponent(TRUE);
	schemeReg->put_TreatAsSecure(TRUE);
	LPCWSTR allowedOrigins[] = { L"https://*", L"http://*", L"evh://*" };
	schemeReg->SetAllowedOrigins(3, allowedOrigins);
	ICoreWebView2CustomSchemeRegistration* schemeRegs[] = { schemeReg.Get() };
	options->SetCustomSchemeRegistrations(1, schemeRegs);

	// [WebView] BrowserExecutableX86Folder / X64Folder: pin a specific
	// browser executable folder; empty key auto-detects Edge (as on master).
	std::wstring execFolderFinal;
	wchar_t* pBrowserExecFolder = nullptr;
	if (const auto& execFolder = GlobalSettings()["WebView"][BROWSER_FOLDER_KEY]; !execFolder.empty())
	{
		execFolderFinal = ExpandEnv(to_utf16(execFolder));
		pBrowserExecFolder = execFolderFinal.data();
	}

	EnterLaunchDirectory();
	const HRESULT created = CreateCoreWebView2EnvironmentWithOptions(pBrowserExecFolder, userDirFinal.data(), options.Get(),
		Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
			[hWnd, fileToLoad, processor, forceShow](HRESULT result, ICoreWebView2Environment* env) -> HRESULT
			{
				LeaveLaunchDirectory(); // the browser process is up (or failed)
				if (FAILED(result))
				{
					DestroyWindow(hWnd);
					return result;
				}

				return env->CreateCoreWebView2Controller(hWnd,
					Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
						[hWnd, fileToLoad, processor, forceShow](HRESULT result, ICoreWebView2Controller* controller) -> HRESULT
						{
							if (FAILED(result))
							{
								DestroyWindow(hWnd);
								return result;
							}

							wil::com_ptr<ICoreWebView2> webview;
							controller->get_CoreWebView2(&webview);

							if (to_int(GlobalSettings()["WebView"]["KeepZoom"]) && gs_ZoomFactor.contains(processor))
								controller->put_ZoomFactor(gs_ZoomFactor[processor]);

							DisableBrowserHotkeys(webview);
							RestrictPage(controller, webview);
							SetColorProfile(webview);
							InstallOfflineMode(webview);
							InstallLinkedFileMenu(webview, hWnd);
							InstallDownloadPrompt(webview, hWnd);
							AddAccleratorKeyHandler(controller, hWnd);

							EventRegistrationToken token;
							webview->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
								[=](ICoreWebView2* webview, ICoreWebView2WebMessageReceivedEventArgs* args)
								{
									wil::unique_cotaskmem_string message;
									if (FAILED(args->TryGetWebMessageAsString(&message)))
										return S_OK;
									wil::unique_cotaskmem_string source;
									args->get_Source(&source);
									ParseAndPostMessage(controller, webview, hWnd, message,
										source ? std::wstring(source.get()) : std::wstring());
									return S_OK;
								}).Get(), &token);

							// Quick-view Tab policy: bake the
							// per-view forwarding flag into every document. The bridge
							// suppresses in-page Tab navigation (preventDefault) and
							// reports CMD_TAB to the host only for WS_CHILD-hosted
							// quick views with [QuickView] PassTabToTC=1; F3 lister
							// and option-off views keep native handling. Ctrl/Alt/Meta
							// presses are never forwarded (Ctrl+Tab stays a page no-op).
							// Lister keys (1-8 switch the view mode, Q closes, W
							// switches "Wrap text", which comes back through
							// ListSendCommand) are not
							// forwarded while a text field has focus: typing a 3 into a
							// filter box would otherwise switch Lister to hex.
							const auto qvIt = gs_QuickView.find(hWnd);
							const bool tabForward = qvIt != gs_QuickView.end() && qvIt->second &&
								to_int(GlobalSettings()["QuickView"]["PassTabToTC"]);
							webview->AddScriptToExecuteOnDocumentCreated(
								std::format(L"window.__evTabForward = {}; window.addEventListener('keydown', event => {{ const t = event.composedPath()[0]; const typing = t instanceof Element && (t.isContentEditable || t.matches('textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file], [type=image])')); if (typing) {{ }} else if (event.code === 'KeyQ') window.chrome.webview.postMessage('CMD_KEY|81'); else if (event.code === 'KeyW' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat) window.chrome.webview.postMessage('CMD_KEY|87'); else if (event.code >= 'Digit1' && event.code <= 'Digit8') window.chrome.webview.postMessage('CMD_KEY|' + event.code.charCodeAt(5)); else if (event.code === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey && window.__evTabForward) {{ event.preventDefault(); window.chrome.webview.postMessage('CMD_TAB|0'); }} }});",
									tabForward ? L"true" : L"false").c_str(),
								nullptr);

							AddApplyStyleScript(webview);
							AddAutoDetectScript(webview);
							AddHistoryScript(webview);
							// Context-menu extensions now run on EVERY view:
							// the "Send link to VirusTotal" item is link-
							// gated (any processor), the Encoding submenu is
							// re-gated inside on the view's encoding-override
							// capability (HTML/MHT).
							AddNativeContextMenu(webview, hWnd);

							controller->add_ZoomFactorChanged(Callback<ICoreWebView2ZoomFactorChangedEventHandler>(
								[=](ICoreWebView2Controller* sender, IUnknown* args)
								{
									double zoom_factor;
									sender->get_ZoomFactor(&zoom_factor);
									gs_ZoomFactor[processor] = zoom_factor;
									return S_OK;
								}).Get(), &token);

							RECT bounds;
							GetClientRect(hWnd, &bounds);
							controller->put_Bounds(bounds);

							// Construct the backend AFTER everything else is set up,
							// then move the shared_ptr into gs_Views. The map owns
							// the backend for the lifetime of the lister window
							// — when ListCloseWindow erases the entry, the COM refs
							// drop and the controller releases.
							auto backend = std::make_shared<WebView2Backend>(controller, webview);
							{
								std::scoped_lock lock(g_viewCreateLock);
								gs_Views[hWnd] = backend;
							}

							// Match the original CreateWebView2Environment: explicitly size the
							// WebView to the HWND's current client rect. Skip if
							// the HWND hasn't been sized yet (e.g. 0x0) — WM_SIZE
							// will set it correctly later.
							RECT initialBounds;
							GetClientRect(hWnd, &initialBounds);
							if (initialBounds.right > initialBounds.left &&
								initialBounds.bottom > initialBounds.top)
							{
								controller->put_Bounds(initialBounds);
							}

							Navigator nav(*backend);
							ForceShowScope force(forceShow);
							if (!nav.Open(fileToLoad))
							{
								// The file vanished (or became unreadable)
								// while WebView2 initialized — decline by
								// tearing down instead of leaving a
								// blank/broken view in TC's panel.
								std::scoped_lock lock(g_viewCreateLock);
								gs_Views.erase(hWnd);
								DestroyWindow(hWnd);
								return S_OK;
							}

							if (GetFocus() == hWnd)
								controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);

							return S_OK;
						}).Get());
			}).Get());
	if (FAILED(created))
		LeaveLaunchDirectory(); // no completion callback will come
	return created;
}
} // namespace

//------------------------------------------------------------------------
HRESULT CreateWebView(void* parentWindow,
                       const std::wstring& fileToLoad,
                       const ProcessorInterface* processor,
                       bool forceShow)
{
	auto hWnd = static_cast<HWND>(parentWindow);
	if (!hWnd)
		return E_INVALIDARG;

	std::scoped_lock lock(g_viewCreateLock);
	return QueueConfigureWebView2(hWnd, fileToLoad, processor, forceShow);
}
//------------------------------------------------------------------------