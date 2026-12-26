#pragma once

#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>

//------------------------------------------------------------------------
// The web view as processors and Navigator see it: WebView2Backend in the
// plugin, MockWebView in the tests.
class IWebView
{
public:
	virtual ~IWebView() = default;

	virtual void NavigateToString(const std::wstring& html,
	                               const std::string& baseUri = "") = 0;
	virtual void Navigate(const std::wstring& uri) = 0;
	virtual void ExecuteScript(const std::wstring& js) = 0;
	virtual void AddScriptToExecuteOnDocumentCreated(const std::wstring& js) = 0;
	virtual void RegisterVirtualHost(const std::wstring& host, const std::filesystem::path& folder) = 0;
	virtual void Print() { ExecuteScript(L"window.print();"); }
	// The colour scheme pages see (prefers-color-scheme), set when Total
	// Commander switches between dark and normal mode. Default no-op.
	virtual void SetPreferredDarkMode(bool) {}
	// Navigator::Open is about to open `file`: unless the view's own
	// history is moving (a link, Back), a new history starts there
	// (ViewHistory.h). Default no-op.
	virtual void NoteOpened(const std::filesystem::path&) {}
	virtual void Close() = 0;

	// The HTML file's raw bytes: kept for the host-side re-decode
	// (ApplyCharsetOverride) and injected into the page as
	// window.__evRawFileBytesB64 for charset auto-detection. Must be called
	// before Navigate(). Default no-op.
	virtual void SetRawFileBytes(const std::vector<uint8_t>&) {}

	// The HTML file's <base href> (e.g. "http://local.example/<urlDir>/"),
	// used by the host-side re-decode (ApplyCharsetOverride) to rebuild
	// relative-ref resolution when it re-renders the pristine bytes as an
	// embedded string. The processor sets it during OpenIn; the backend
	// retains it for the override/auto-detect re-render. Default no-op.
	virtual void SetHtmlBaseHref(const std::string& baseHref) {}

	// The directory of the file currently being viewed, reported by the
	// processor during OpenIn and read back by the host at save time
	// (EML attachment folder defaulting). The
	// backend retains it as-is; the save handlers use it directly as the
	// picker's default folder. Default no-op / empty = no default.
	virtual void SetCurrentFileDirectory(const std::filesystem::path&) {}
	virtual std::filesystem::path GetCurrentFileDirectory() const { return {}; }

	// Page-requested host-side file read (EdgeViewer issue #86, Option B): in-viewer
	// cross-file navigation on Windows network shares, where XHR from the
	// opaque NavigateToString origin cannot reach the evh:// custom scheme.
	// The page posts CMD_READFILE|<id>|<url>; the backend reads the file
	// with the same mapping + containment as its scheme handler and
	// replies via window.__evHostReadDone(<id>, '<base64>' | null).
	// Default no-op.
	virtual void ServeHostFileRead(const std::wstring&, const std::wstring&) {}

	// Manual encoding selection (EdgeViewer issue #66): the host-side native
	// "Encoding" submenu is only meaningful on views whose processor can
	// re-decode its source bytes (HTML, MHT). The processor reports this
	// through supportsEncodingOverride() during OpenIn so the backend can
	// gate the menu without guessing from the page URL. Default no-op.
	virtual void SetEncodingOverrideSupported(bool) {}

	// Whether the current view can re-decode its source bytes (HTML/MHT).
	// The backends set it during OpenIn; the host's context-menu builder
	// uses it to gate the Encoding submenu per view now that the menu hook
	// runs on every view. Default false.
	virtual bool SupportsEncodingOverride() const { return false; }

	// Distinguishes the TWO host-visible re-decode schemes under the
	// single Encoding submenu (EdgeViewer issue #66):
	//   - HTML views re-decode HOST-SIDE: ApplyCharsetOverride splices a
	//     <meta charset> into the pristine cached bytes and re-renders.
	//   - MHT views re-decode PAGE-SIDE: the mhtml loader defines
	//     window.__evEncodingApply and the backend dispatches the tag to
	//     it via ExecuteScript. ApplyCharsetOverride on an MHT view MUST
	//     therefore take that branch, never the byte-splice.
	// Processors report which during OpenIn (HtmlProcessor -> true;
	// BaseFileProcessor/MHT -> false). Default no-op.
	virtual void SetEncodingOverrideHtml(bool) {}

	// Host-side HTML charset override: the backend re-splices `<meta charset="<tag>">` plus
	// the same `<base href>` the processor used into its cached pristine
	// source bytes and performs a fresh embedded-string render, so the
	// engine's own HTML parser does the decoding. Empty `tag` = "Auto-detect"
	// (re-render pristine bytes with engine sniffing). On MHT views
	// (SetEncodingOverrideHtml(false)) the tag is instead dispatched to the
	// loader's window.__evEncodingApply.
	virtual void ApplyCharsetOverride(const std::wstring& tag) = 0;

	// Active encoding override for the current view, used to check the
	// right entry in the Encoding submenu. Empty string = "Auto-detect"
	// (engine sniffing is active). Transient: resets to empty on every
	// Navigate/NavigateToString. Default returns empty.
	virtual std::wstring GetActiveEncodingTag() const { return L""; }

	// Provisional auto-detected encoding: called
	// by the host when the page posts CMD_AUTO_ENCODING (<tag>). Applies the
	// same host-side transcode as ApplyCharsetOverride but marks the result
	// as AUTO (not user-picked), so a later explicit menu pick still wins and
	// the Auto-detect menu item can show the suggestion. Empty tag = no-op.
	virtual void ApplyAutoDetectedEncoding(const std::wstring& tag) = 0;

	// Display-only counterpoint to ApplyAutoDetectedEncoding: called by the
	// host when the page posts CMD_AUTO_ENCODING_REPORT (<tag>) because the
	// engine already decoded the bytes with the detected code page (data shown
	// as-is, or a genuine declared charset), so no re-decode is needed. Records
	// the tag so the Encoding submenu can display "Auto: <codepage>" even though
	// nothing was re-rendered. Never mutates the view. Empty tag = no-op.
	virtual void ReportAutoDetectedEncoding(const std::wstring& tag) = 0;

	// The encoding auto-detection suggested for the current view ("" if none
	// or if the user picked manually). Used by the menu to render e.g.
	// "Auto-detect (Windows-1251)". Default returns empty.
	virtual std::wstring GetAutoSuggestedTag() const { return L""; }

	// Page-side re-decode failure (charset override): a loader's
	// window.__evEncodingApply could not apply the user's chosen code page
	// and posted CMD_ENCODING_APPLY_FAILED to the host. The view is handed
	// back to auto-detection: the optimistic manual pick is abandoned
	// (ActiveEncodingTag clears, the menu returns to Auto-detect) and the
	// latches are re-armed so the loader's fresh detection report can restore
	// the "Auto: <tag>" hint. Virtual, no-op default: only HTML views
	// re-decode host-side (no page can post this) and MHT re-decode failure
	// is inherently page-side.
	virtual void OnEncodingApplyFailed() {}
	// Privileged JS->host commands the current view may use (a mask of
	// HostCommand bits, WebPolicy.h). ProcessorRegistry sets it from the
	// opening processor before every OpenIn, so a view never inherits the
	// grants of the previous file. The bridge checks it with
	// IsHostCommandAllowed. Default: no grants.
	virtual void SetHostCommands(unsigned granted) { m_hostCommands = granted; }
	virtual unsigned GetHostCommands() const { return m_hostCommands; }

	// The file a view with the FileMenu grant shows (a shortcut's target,
	// not the shortcut): what CMD_FILEMENU opens the menu for.
	void SetShownFile(const std::filesystem::path& file) { m_shownFile = file; }
	const std::filesystem::path& GetShownFile() const { return m_shownFile; }

private:
	unsigned m_hostCommands = 0;
	std::filesystem::path m_shownFile;
};
//------------------------------------------------------------------------
