#pragma once

#include "IWebView.h"
#include "ViewHistory.h"
#include <wil/com.h>
#include <webview2.h>

#include <filesystem>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <utility>
#include <vector>

//------------------------------------------------------------------------
// Windows implementation of IWebView, wrapping the existing WebView2
// COM objects. Windows-only view setup (color profile, accelerator-key
// handler, zoom hotkey, JS message bridge) is registered in the
// factory function and is not part of the IWebView contract.
class WebView2Backend : public IWebView
{
public:
	WebView2Backend(wil::com_ptr<ICoreWebView2Controller> controller,
	                wil::com_ptr<ICoreWebView2> webview);

	void NavigateToString(const std::wstring& html,
	                       const std::string& baseUri = "") override;
	void Navigate(const std::wstring& uri) override;
	void ExecuteScript(const std::wstring& js) override;
	void AddScriptToExecuteOnDocumentCreated(const std::wstring& js) override;
	void RegisterVirtualHost(const std::wstring& host, const std::filesystem::path& folder) override;
	void Close() override;
	void SetRawFileBytes(const std::vector<uint8_t>& bytes) override;
	void SetEncodingOverrideSupported(bool supported) override;
	bool SupportsEncodingOverride() const override;
	void SetEncodingOverrideHtml(bool isHtml) override;
	void SetHtmlBaseHref(const std::string& baseHref) override;
	void SetPreferredDarkMode(bool dark) override;
	void SetCurrentFileDirectory(const std::filesystem::path& path) override;
	std::filesystem::path GetCurrentFileDirectory() const override;
	void ApplyCharsetOverride(const std::wstring& tag) override;
	std::wstring GetActiveEncodingTag() const override;
	void ApplyAutoDetectedEncoding(const std::wstring& tag) override;
	void ReportAutoDetectedEncoding(const std::wstring& tag) override;
	std::wstring GetAutoSuggestedTag() const override;
	void OnEncodingApplyFailed() override;

	// Issue #86 (Option B): page-requested host-side file read for
	// in-viewer cross-file navigation on network shares, served through
	// the evh:// scheme whose handler XHR cannot reach from the opaque
	// NavigateToString origin. The host reads the file and replies with
	// window.__evHostReadDone(<id>, '<base64>' | null).
	void ServeHostFileRead(const std::wstring& reqId, const std::wstring& url) override;

	// A link the user clicked to http(s):// or evh://local.example/<rel>:
	// the file it names below the document's served folder (same mapping
	// and containment as evh://), or false for any other URI.
	bool ResolveServedFile(const std::wstring& uri, std::filesystem::path& outPath);
	// The linked file a clicked link left for the lister window's menu
	// (WM_WEBVIEW_LINKED_FILE); empty when there is none. Taken once.
	// With the link's #fragment (LinkFragment), taken with the file.
	void SetLinkedFile(const std::filesystem::path& path, const std::wstring& fragment)
	{
		m_linkedFile = path;
		m_linkedFragment = fragment;
	}
	std::filesystem::path TakeLinkedFile(std::wstring& fragment)
	{
		fragment = std::exchange(m_linkedFragment, {});
		return std::exchange(m_linkedFile, {});
	}
	// Downloads the engine started, each held by its deferral until the
	// lister window has asked where to save it (WM_WEBVIEW_DOWNLOAD).
	struct PendingDownload
	{
		wil::com_ptr<ICoreWebView2DownloadStartingEventArgs> args;
		wil::com_ptr<ICoreWebView2Deferral> deferral;
	};
	void AddPendingDownload(PendingDownload download) { m_downloads.push_back(std::move(download)); }
	std::vector<PendingDownload> TakePendingDownloads() { return std::exchange(m_downloads, {}); }
	// While set, Navigate() appends it to the URL (a PDF's "page=5") and
	// NavigateToString() hands it to the page (WithInitialHash): set
	// around the Navigator::Open of a linked file only.
	void SetPendingFragment(const std::wstring& fragment) { m_pendingFragment = fragment; }

	// Back and forward (ViewHistory.h). Files opened while a move is on
	// (SetHistoryMove) leave the history to the caller; any other open is
	// Total Commander's and starts it again.
	void NoteOpened(const std::filesystem::path& file) override;
	ViewHistory& History() { return m_history; }
	void SetHistoryMove(bool on) { m_historyMove = on; }
	// The next document opens scrolled to `scrollY` (-1: none), in place
	// of the pending fragment.
	void SetPendingScroll(long scrollY) { m_pendingScroll = scrollY; }
	// Asks the page what it shows and how far it is scrolled
	// (window.__evPlace, ParsePlaceReport); `done` gets an empty href and
	// -1 when it cannot tell (a PDF, a page that overrode the function).
	void CapturePlace(std::function<void(const std::wstring& href, long scrollY)> done);
	// Asks the page to go back (dir < 0) or forward in its own history
	// (window.__evStep: anchors, files rendered in place); `done` gets
	// whether it did.
	void StepPage(int dir, std::function<void(bool handled)> done);
	// True, once, when a navigation to `file` is the one Navigate() just
	// started rather than a click on a link.
	bool TakeHostNavigation(const std::filesystem::path& file)
	{
		if (m_hostNavigation.empty() || m_hostNavigation != file)
			return false;
		m_hostNavigation.clear();
		return true;
	}

	// For the WebLister WndProc (resize, focus); not part of IWebView.
	wil::com_ptr<ICoreWebView2Controller> GetController() const { return mController; }

private:
	// Installs the evh:// WebResourceRequested handler that serves a
	// ForcedHtmlExt file (and its relative subresources) from the mapped
	// folder with Content-Type: text/html for .xml/.xhtml (see
	// HtmlProcessor -- Windows only). No-op after the first call.
	void InstallForcedHtmlSchemeHandler();
	// Translation + serving half of the evh:// handler (see .cpp).
	bool BuildForcedHtmlResponse(const wchar_t* uri, ICoreWebView2Environment* environment,
	                             ICoreWebView2WebResourceResponse** outResponse);
	// Issue #86 (Option B): maps an evh:// URI to a validated in-folder
	// file path (same mapping + containment as BuildForcedHtmlResponse)
	// for a page-requested host-side read (ServeHostFileRead).
	bool ResolveEvhFilePath(const wchar_t* uri, std::filesystem::path& outPath);
	static bool IsCrossFileNavigationTarget(const std::filesystem::path& path);
	// Guard for m_hostFolders (written on OpenIn, read on the
	// WebResourceRequested callback thread).
	std::mutex m_hostFoldersMutex;
	std::map<std::wstring, std::filesystem::path> m_hostFolders;
	bool m_forcedHtmlHandlerInstalled = false;
	std::filesystem::path m_linkedFile;
	std::wstring m_linkedFragment;
	std::vector<PendingDownload> m_downloads;
	std::wstring m_pendingFragment;
	std::filesystem::path m_hostNavigation; // see Navigate()
	ViewHistory m_history;
	bool m_historyMove = false;
	long m_pendingScroll = -1;
	std::shared_ptr<long> m_scrollAfterLoad = std::make_shared<long>(-1); // see the constructor
	EventRegistrationToken m_forcedHtmlToken{};

	wil::com_ptr<ICoreWebView2Controller> mController;
	wil::com_ptr<ICoreWebView2> mWebView;

	// Host-side charset override state:
	// pristine source bytes cached by SetRawFileBytes (set by the HTML
	// processor before render) and the base URI used by the last embedded
	// render, reused to rebuild relative-ref resolution on re-decode.
	std::vector<uint8_t> m_rawFileBytes;
	std::string m_baseUri;
	std::wstring m_lastNavigateUri;    // last real Navigate() target (HTML file)
	std::filesystem::path m_currentFileDir; // opened file (EML save folder default)
	bool m_encodingOverrideSupported = false; // true for HTML and MHT (EdgeViewer issue #66)
	bool m_encodingOverrideHtml = false;
	std::wstring m_activeEncodingTag;  // "" = auto-detect (default)
	bool m_userPicked = false;         // a manual menu pick was made
	bool m_autoApplied = false;        // an auto-re-decode was applied
	std::wstring m_autoSuggestedTag;   // encoding auto-detection suggested
	bool m_autoAlreadyApplied = false; // latch: auto already ran for this logical load
};
//------------------------------------------------------------------------
