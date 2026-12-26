#include "WebLister.h"
#include "Globals.h"
#include "Navigator.h"
#include "IWebView.h"
#include "WebPolicy.h"
#include "WebView/WebView2Backend.h"

#include <ShlObj.h>
#include <wrl/client.h>
#include <windows.h>
#include <string>
#include <shlwapi.h>
#include <webview2.h>

//------------------------------------------------------------------------
// Free helpers used by the WndProc: pluginWndProc handles WM_COPYDATA etc.
// inside the WebLister window; showPopupMenu is the shell right-click
// menu (Windows-only feature).
static LRESULT CALLBACK pluginWndProc(HWND hWnd, UINT message, WPARAM wParam, LPARAM lParam);
static void showPopupMenu(HWND hWnd, const std::wstring& filename, bool showInTc = false);
static bool IsTotalCommanderHost();
static void ShowInTotalCommander(const std::wstring& path, bool newTab);
static void FollowLink(HWND hWnd, const std::filesystem::path& path, const std::wstring& fragment);
static void GoInHistory(HWND hWnd, int dir, bool pageAsked);

void WebLister::RegisterClass(HINSTANCE hinst)
{
	static bool registered = false;
	if (registered)
		return;
	registered = true;

	WNDCLASSA wc = {};
	wc.hInstance = hinst;
	wc.lpfnWndProc = pluginWndProc;
	wc.lpszClassName = EDGE_LISTER_CLASS;
	RegisterClassA(&wc);
}
//------------------------------------------------------------------------
LRESULT CALLBACK pluginWndProc(HWND hWnd, UINT message, WPARAM wParam, LPARAM lParam)
{
	if (const auto& it = gs_Views.find(hWnd); it != std::end(gs_Views))
	{
		IWebView* webView = it->second.get();

		switch (message)
		{
		case WM_SIZE:	// resize webview according to WebLister size
			{
				RECT bounds;
				GetClientRect(hWnd, &bounds);
				if (auto* wv2 = dynamic_cast<WebView2Backend*>(webView))
				{
					wil::com_ptr<ICoreWebView2Controller> ctrl = wv2->GetController();
					if (ctrl) ctrl->put_Bounds(bounds);
				}
			}
			break;

		case WM_COPYDATA:
			// TC's WLX callbacks
			// (ListLoadNextW/ListSearchTextW/ListPrintW) all fire on
			// the same thread that owns the lister HWND. We removed
			// the Navigator::Open/Print/Search dispatch from this
			// handler — those callers now invoke Navigator directly.
			// WM_COPYDATA remains here ONLY for CMD_MENU (the
			// loader-initiated right-click shell menu), which is a
			// separate JS->host IPC path and not part of the WLX
			// callback set.
			{
				auto pcds = (COPYDATASTRUCT*)lParam;
				auto strData = std::wstring((wchar_t*)pcds->lpData);

				if (pcds->dwData == CMD_MENU)
					showPopupMenu(hWnd, strData);
			}
			break;

		case WM_WEBVIEW_LINKED_FILE:
			// A clicked link to a file the engine does not show (see
			// InstallLinkedFileMenu). The path comes from the backend, never
			// from the message, which any program could post.
			if (auto* wv2 = dynamic_cast<WebView2Backend*>(webView))
			{
				std::wstring fragment;
				const auto path = wv2->TakeLinkedFile(fragment);
				if (path.empty())
					break;
				std::error_code ec;
				if (!std::filesystem::exists(ForFileApi(path), ec))
				{
					const std::wstring text = L"The linked file does not exist:\n" + path.wstring();
					MessageBoxW(hWnd, text.c_str(), L"TCWebView", MB_OK | MB_ICONINFORMATION);
				}
				else if (std::filesystem::is_directory(ForFileApi(path), ec))
					showPopupMenu(hWnd, path.wstring(), IsTotalCommanderHost());
				// One of the plugin's viewers, as if Total Commander had opened
				// the file, at the link's #fragment (a heading of a Markdown
				// file, a page of a PDF); a type none of them takes gets the menu.
				else
					FollowLink(hWnd, path, fragment);
			}
			break;

		case WM_WEBVIEW_FILE_MENU:
			// The path in the plain text and hex view's bar (CMD_FILEMENU):
			// the menu a linked file gets. The file is the one the host
			// opened, never named by the page or by this message.
			if ((webView->GetHostCommands() & HostCommand::FileMenu) && !webView->GetShownFile().empty())
				showPopupMenu(hWnd, webView->GetShownFile().wstring(), IsTotalCommanderHost());
			break;

		case WM_WEBVIEW_DOWNLOAD:
			// Downloads the engine started (InstallDownloadPrompt): each goes
			// where the user picks in "Save as", or nowhere.
			if (auto* wv2 = dynamic_cast<WebView2Backend*>(webView))
				for (auto& download : wv2->TakePendingDownloads())
				{
					wil::unique_cotaskmem_string suggested;
					std::filesystem::path proposal;
					if (SUCCEEDED(download.args->get_ResultFilePath(&suggested)) && suggested)
						proposal = suggested.get();
					const std::wstring target = PickSaveFile(hWnd, proposal.parent_path().wstring(),
						SanitizeAttachmentName(proposal.filename().wstring()));
					if (target.empty())
						download.args->put_Cancel(TRUE);
					else
						download.args->put_ResultFilePath(target.c_str());
					download.deferral->Complete();
				}
			break;

		case WM_WEBVIEW_HISTORY:
			GoInHistory(hWnd, wParam == 1 ? 1 : -1, lParam == 1);
			break;

		case WM_SETFOCUS:
			{
				if (auto* wv2 = dynamic_cast<WebView2Backend*>(webView))
				{
					wil::com_ptr<ICoreWebView2Controller> ctrl = wv2->GetController();
					if (ctrl) ctrl->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
				}
			}
			break;

		case WM_WEBVIEW_JS_KEYDOWN:
			{
				// W is Lister's "Wrap text", which comes back through
				// ListSendCommand. Quick view has no such setting (and
				// TC's panel would take the W for a quick search), so
				// there it switches the page's wrapping directly.
				if (wParam == 'W')
				{
					const auto qv = gs_QuickView.find(hWnd);
					if (qv != gs_QuickView.end() && qv->second)
					{
						gs_WrapText = !gs_WrapText;
						if (webView)
							webView->ExecuteScript(gs_WrapText ? L"window.__evSetWrap && window.__evSetWrap(true);"
							                                   : L"window.__evSetWrap && window.__evSetWrap(false);");
						break;
					}
				}
				if ((wParam >= '1' && wParam <= '8') || wParam == 'Q' || wParam == 'W')
					PostMessage(GetParent(hWnd), WM_KEYDOWN, wParam, NULL);
				break;
			}
		case WM_WEBVIEW_KEYDOWN:
			{
				PostMessage(GetParent(hWnd), WM_KEYDOWN, wParam, NULL);
			}
			break;
		}
	}

	return DefWindowProc(hWnd, message, wParam, lParam);
}
//------------------------------------------------------------------------
// Back and forward between files (ViewHistory.h). The window's backend is
// looked up again in every callback: the lister may have closed meanwhile.
static WebView2Backend* BackendOf(HWND hWnd)
{
	const auto it = gs_Views.find(hWnd);
	return it == gs_Views.end() ? nullptr : dynamic_cast<WebView2Backend*>(it->second.get());
}

// The file the page shows, from its address (CapturePlace); empty when it
// is not a served file (a loader page: the file the view opened).
static std::filesystem::path ShownFile(WebView2Backend& wv2, const std::wstring& href)
{
	std::filesystem::path file;
	if (href.empty() || !wv2.ResolveServedFile(href, file))
		return {};
	std::error_code ec;
	return std::filesystem::is_regular_file(ForFileApi(file), ec) ? file : std::filesystem::path();
}

// Opens `place` as the view's next document, where it was read or at its
// link's anchor, leaving the history to the caller.
static bool OpenPlace(WebView2Backend& wv2, const ViewPlace& place)
{
	wv2.SetHistoryMove(true);
	if (place.scrollY >= 0)
		wv2.SetPendingScroll(place.scrollY);
	else
		wv2.SetPendingFragment(place.fragment);
	const bool opened = Navigator(wv2).Open(place.file);
	wv2.SetPendingFragment({});
	wv2.SetPendingScroll(-1);
	wv2.SetHistoryMove(false);
	return opened;
}

// A clicked link to `path`: where the page is read is noted first, for
// Back to return to.
void FollowLink(HWND hWnd, const std::filesystem::path& path, const std::wstring& fragment)
{
	auto* wv2 = BackendOf(hWnd);
	if (!wv2)
		return;
	wv2->CapturePlace([hWnd, path, fragment](const std::wstring& href, long scrollY)
	{
		auto* wv2 = BackendOf(hWnd);
		if (!wv2)
			return;
		const auto shown = ShownFile(*wv2, href);
		const ViewPlace next{ path, fragment };
		if (OpenPlace(*wv2, next))
			wv2->History().Follow(next, shown, scrollY);
		else
			showPopupMenu(hWnd, path.wstring(), IsTotalCommanderHost());
	});
}

// Back (dir -1) or forward (1): in the page's own history first (anchors,
// files rendered in place), then between the files links opened.
void GoInHistory(HWND hWnd, int dir, bool pageAsked)
{
	auto* wv2 = BackendOf(hWnd);
	if (!wv2)
		return;
	if (!pageAsked)
	{
		wv2->StepPage(dir, [hWnd, dir](bool handled)
		{
			if (!handled)
				GoInHistory(hWnd, dir, true);
		});
		return;
	}
	if (!wv2->History().Peek(dir))
		return;
	wv2->CapturePlace([hWnd, dir](const std::wstring& href, long scrollY)
	{
		auto* wv2 = BackendOf(hWnd);
		if (!wv2)
			return;
		const ViewPlace* target = wv2->History().Peek(dir);
		if (!target)
			return;
		const ViewPlace place = *target;
		const auto shown = ShownFile(*wv2, href);
		std::error_code ec;
		if (std::filesystem::exists(ForFileApi(place.file), ec) && OpenPlace(*wv2, place))
			wv2->History().Step(dir, shown, scrollY);
		else
		{
			// Deleted or renamed since: skipped, the next press goes on.
			wv2->History().Drop(dir);
			MessageBeep(MB_ICONWARNING);
		}
	});
}
//------------------------------------------------------------------------
// Running inside Total Commander (totalcmd.exe, totalcmd64.exe), whose
// command line can show a file in a panel.
bool IsTotalCommanderHost()
{
	wchar_t exe[MAX_PATH];
	const DWORD n = GetModuleFileNameW(nullptr, exe, MAX_PATH);
	if (n == 0 || n >= MAX_PATH)
		return false;
	const wchar_t* name = PathFindFileNameW(exe);
	return _wcsicmp(name, L"totalcmd.exe") == 0 || _wcsicmp(name, L"totalcmd64.exe") == 0;
}
//------------------------------------------------------------------------
// The running Total Commander shows `path` in the active panel, its cursor
// on the file: /O hands the command line to the running instance, /S makes
// /L the active (source) panel, /A keeps it from entering an archive (a
// .docx is a ZIP) and puts the cursor on it instead, /B (newTab) opens a
// tab for it in the background (like /T, which would switch to it),
// leaving the panel's current tab as it is and on display.
void ShowInTotalCommander(const std::wstring& path, bool newTab)
{
	wchar_t exe[MAX_PATH];
	const DWORD n = GetModuleFileNameW(nullptr, exe, MAX_PATH);
	if (n == 0 || n >= MAX_PATH || path.find(L'"') != std::wstring::npos)
		return;
	std::wstring folder = exe;
	folder.resize(folder.find_last_of(L'\\') + 1);
	// A path ending in '\' would escape the closing quote.
	std::wstring target = path;
	while (target.size() > 3 && target.back() == L'\\')
		target.pop_back();
	std::wstring cmd = L"\"" + std::wstring(exe) + (newTab ? L"\" /O /B /S /A /L=\"" : L"\" /O /S /A /L=\"") + target + L"\"";
	STARTUPINFOW si{ sizeof(si) };
	PROCESS_INFORMATION pi{};
	if (CreateProcessW(exe, cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, folder.c_str(), &si, &pi))
	{
		CloseHandle(pi.hThread);
		CloseHandle(pi.hProcess);
	}
}
//------------------------------------------------------------------------
// The shell's menu of the item `pidl`, its commands put into `menu` (ids
// 1..0x7FFF); null when the shell gives none.
static Microsoft::WRL::ComPtr<IContextMenu> ShellMenu(HWND hWnd, PCIDLIST_ABSOLUTE pidl, HMENU menu)
{
	Microsoft::WRL::ComPtr<IShellFolder> folder;
	Microsoft::WRL::ComPtr<IContextMenu> contextMenu;
	PCUITEMID_CHILD child = nullptr;
	if (!pidl || FAILED(SHBindToParent(pidl, IID_PPV_ARGS(&folder), &child)) ||
	    FAILED(folder->GetUIObjectOf(hWnd, 1, &child, IID_IContextMenu, nullptr,
	                                 reinterpret_cast<void**>(contextMenu.GetAddressOf()))) || !contextMenu ||
	    FAILED(contextMenu->QueryContextMenu(menu, 0, 1, 0x7FFF, CMF_NORMAL)) || GetMenuItemCount(menu) <= 0)
		return nullptr;
	return contextMenu;
}
//------------------------------------------------------------------------
void showPopupMenu(HWND hWnd, const std::wstring& filename, bool showInTc)
{
	POINT point;
	GetCursorPos(&point);

	if (FAILED(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE)))
		return;
	// The shell objects are released before CoUninitialize.
	if (HMENU hMenu = CreatePopupMenu())
	{
		PIDLIST_ABSOLUTE pidl = nullptr;
		Microsoft::WRL::ComPtr<IContextMenu> pContextMenu;
		if (SUCCEEDED(SHParseDisplayName(filename.c_str(), nullptr, &pidl, 0, nullptr)))
			pContextMenu = ShellMenu(hWnd, pidl, hMenu);
		if (!pContextMenu)
		{
			// Some folders are not shown by the shell as files:
			// C:\Windows\Fonts lists fonts and knows no "segoeui.ttf". An
			// item made from the path alone, without looking at the
			// folder, is a plain file in a plain folder.
			CoTaskMemFree(pidl);
			pidl = SHSimpleIDListFromPath(filename.c_str());
			while (GetMenuItemCount(hMenu) > 0 && DeleteMenu(hMenu, 0, MF_BYPOSITION)) {}
			pContextMenu = ShellMenu(hWnd, pidl, hMenu);
		}
		CoTaskMemFree(pidl);

		// Our own commands, above the shell's, and there without them too:
		// a background tab; the current tab (in quick view
		// this moves the quick view on to the file, shown
		// by whichever lister plugin takes its type); the
		// current tab and close the viewer, as Q does.
		constexpr UINT kShowInTc = 0x8000, kShowInTcHere = 0x8001, kShowInTcClose = 0x8002;
		if (showInTc)
		{
			UINT at = 0;
			InsertMenuW(hMenu, at++, MF_BYPOSITION | MF_STRING, kShowInTc, L"Show in Total Commander (background tab)");
			InsertMenuW(hMenu, at++, MF_BYPOSITION | MF_STRING, kShowInTcHere, L"Show in Total Commander (this tab)");
			InsertMenuW(hMenu, at++, MF_BYPOSITION | MF_STRING, kShowInTcClose, L"Show in Total Commander and close viewer");
			if (pContextMenu)
				InsertMenuW(hMenu, at, MF_BYPOSITION | MF_SEPARATOR, 0, nullptr);
		}
		if (GetMenuItemCount(hMenu) > 0)
		{
			// A menu raised from a posted message (a link
			// click) is not shown until the mouse moves
			// unless its owner's window is in the
			// foreground; WM_NULL lets it close normally
			// (TrackPopupMenu's documented remarks).
			SetForegroundWindow(GetAncestor(hWnd, GA_ROOT));
			const UINT uCmd = TrackPopupMenuEx(hMenu, TPM_RETURNCMD | TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RIGHTBUTTON, point.x, point.y, hWnd, NULL);
			PostMessage(hWnd, WM_NULL, 0, 0);

			if (uCmd == kShowInTc || uCmd == kShowInTcHere)
				ShowInTotalCommander(filename, uCmd == kShowInTc);
			else if (uCmd == kShowInTcClose)
			{
				ShowInTotalCommander(filename, false);
				// The lister closes as on the user's Q
				// (WM_WEBVIEW_JS_KEYDOWN forwards it the same way).
				PostMessage(GetParent(hWnd), WM_KEYDOWN, 'Q', 0);
			}
			else if (uCmd != 0 && pContextMenu)
			{
				CMINVOKECOMMANDINFOEX ici = { sizeof(CMINVOKECOMMANDINFOEX) };
				ici.fMask = CMIC_MASK_PTINVOKE;
				ici.hwnd = hWnd;
				ici.ptInvoke = point;
				ici.lpVerb = MAKEINTRESOURCEA(uCmd - 1);
				ici.nShow = SW_SHOWNORMAL;

				pContextMenu->InvokeCommand((LPCMINVOKECOMMANDINFO)&ici);
			}
		}
		DestroyMenu(hMenu);
	}
	CoUninitialize();
}
//------------------------------------------------------------------------
