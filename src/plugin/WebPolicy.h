#pragma once

#include <string>

//------------------------------------------------------------------------
// URI classification for [WebView] OfflineMode: whether a request may
// proceed while offline mode is active. Malformed URIs fail closed
// (classified non-local).
bool IsLocalUri(const std::wstring& uri);
bool IsLocalUri(const std::string& uri);
//------------------------------------------------------------------------

#include <filesystem>
#include <optional>
#include <string_view>

//------------------------------------------------------------------------
// JS->host bridge policy.
//
// Every document can post messages to the host: the plugin's own loader
// pages, but also the HTML file being viewed and anything a document
// injects into a loader page. Commands that reach the file system or the
// shell are therefore granted per view: the processor that opened the view
// declares the ones its loader needs (ProcessorInterface::hostCommands),
// and they are honoured only from a loader document (NavigateToString or
// the oversized-loader host), never from a document served from the
// viewed folder. Unknown commands are refused.
namespace HostCommand
{
enum : unsigned
{
	None           = 0,
	ReadFile       = 1u << 0, // CMD_READFILE: Markdown/RST cross-file navigation
	ShellMenu      = 1u << 1, // CMD_MENU: directory view right-click
	SaveAttachment = 1u << 2, // CMD_SAVE, CMD_SAVEALL: EML attachment save
	FileMenu       = 1u << 3, // CMD_FILEMENU: the plain text and hex view's own file
};
}

// The grant a command needs: HostCommand::None for the harmless ones
// (keys, zoom, charset detection), a HostCommand bit for the privileged
// ones; nullopt for a command the host does not know.
std::optional<unsigned> RequiredHostGrant(std::wstring_view command);

// A document the plugin generated itself: an embedded string
// (about:blank, data:) or an oversized loader on lister.example.
bool IsLoaderDocumentUri(std::wstring_view sourceUri);

// The grant half of IsHostCommandAllowed.
bool IsHostCommandGranted(std::wstring_view command, unsigned granted);
// Grant and sender: what the WebView2 bridge checks.
bool IsHostCommandAllowed(std::wstring_view command, std::wstring_view sourceUri, unsigned granted);

// Strict number parsing for bridge arguments: the whole text must be the
// number (no exceptions, unlike std::stoi/std::stod).
std::optional<int> ParseBridgeInt(std::wstring_view text);
std::optional<double> ParseBridgeDouble(std::wstring_view text);

// A charset label as the detection glue and the Encoding menu use them:
// 1-40 characters of [A-Za-z0-9._:-], so a tag is safe to splice into a
// quoted script argument.
bool IsCharsetLabel(std::wstring_view tag);

// True when `candidate` names an entry directly inside `dir` (no "." or
// "..", no other folder, compared case-insensitively on Windows).
bool IsDirectChildOf(const std::filesystem::path& dir, const std::filesystem::path& candidate);
//------------------------------------------------------------------------

#include <filesystem>
#include <optional>

//------------------------------------------------------------------------
// Joins a decoded, page-supplied relative path to a served folder. Fails
// (nullopt) for anything that could leave the folder or name something
// other than a file below it: a ".." segment, an absolute path, a drive
// or UNC prefix, or (on Windows) a ':' (drive letters, NTFS streams).
// Engines already remove dot segments from URLs, so legitimate requests
// never contain "..".
std::optional<std::filesystem::path> ResolveBelowFolder(const std::filesystem::path& folder,
                                                        const std::wstring& relative);
// The same for a narrow path.
std::optional<std::filesystem::path> ResolveBelowFolder(const std::filesystem::path& folder,
                                                        const std::string& relative);
//------------------------------------------------------------------------

#include <string>
#include <string_view>

//------------------------------------------------------------------------
// Escaping for text the host splices into loader templates. File and
// folder names come from the disk and can contain any of & < > " ' `
// (most of them legal on Windows, all of them on SMB shares).

// For HTML text and double- or single-quoted attribute values.
std::wstring HtmlEscape(std::wstring_view text);
// A complete double-quoted JavaScript string literal (quotes included)
// that is also safe inside an inline <script> element.
std::wstring JsStringLiteral(std::wstring_view text);

#include <utility>
#include <vector>
// A script that switches an open page between normal and dark mode by
// exchanging its stylesheet links: each <link rel="stylesheet"> whose URL
// is one of `sheets`' (normal, dark) pairs for the other mode gets the
// one for `dark`. It also sets window.__IS_DARK__ and dispatches an
// "ev-theme" event on document ({ detail: { dark } }) for pages that
// draw colours themselves. The document is not reloaded.
std::wstring BuildThemeSwapScript(const std::vector<std::pair<std::wstring, std::wstring>>& sheets, bool dark);
//------------------------------------------------------------------------

#include <string>

//------------------------------------------------------------------------
// [WebView] OfflineMode, engine level. The WebResourceRequested filter
// sees ordinary requests only: not DNS prefetch and preconnect, not
// WebSocket handshakes, not WebRTC/STUN traffic. These switches, added
// to the browser arguments when OfflineMode is on, make the engine fail
// all of them before they reach the network: every host name resolves
// to nothing, everything that would use a proxy goes to a closed local
// port, and WebRTC may not send UDP outside that proxy. The plugin's
// virtual hosts and custom schemes are served inside the engine and are
// not affected.
std::wstring OfflineBrowserArguments();

// [WebView] OfflineMode stops every navigation to the web. A web link the
// user clicks goes to the default browser instead, if [WebView]
// OfflineLinksInBrowser allows it (on unless "0"). Only a navigation the
// user started (a click, not a page's own script or a redirect) to an
// http: or https: URL that is not the plugin's own (IsLocalUri) qualifies,
// and only as the engine gives it: plain ASCII, no spaces or controls, at
// most 2048 characters, with a host. Anything else stays blocked.
bool OfflineLinksInBrowserEnabled(const std::string& value);
bool IsLinkForDefaultBrowser(const std::wstring& uri, bool userInitiated, bool redirected);

// A web page: a clicked link to another #anchor of the page on display
// is left to the engine, so it is an entry of the page's own history. A
// clicked link to any other file of the document's folder, web pages
// included, is opened by the plugin's own viewers (HTML, PDF, Markdown,
// CSV, images: as if Total Commander opened it), so Back can open it
// again (ViewHistory.h), or, when none takes it (a .docx, a .zip), gets
// the file's shell menu: from the engine it went nowhere (PDF from a page
// link stayed blank) or would have started a download.
bool IsPageLink(const std::filesystem::path& extension);

// The #fragment of such a link (a heading, "page=5" of a PDF), so the
// view that opens the file can go there: 1 to 200 characters of what a
// URL fragment may hold (RFC 3986), percent escapes left as they are;
// empty when there is none or it holds anything else.
std::wstring LinkFragment(const std::wstring& uri);
// `html` (a loader page) with window.__evInitialHash set to `fragment`
// by a script right after its <head> tag; evToc.build() scrolls to that
// anchor once the document is rendered. Unchanged without a <head>.
std::wstring WithInitialHash(const std::wstring& html, const std::wstring& fragment);
// The same with window.__evInitialScroll = scrollY: going back to a
// place restores where it was read, which evToc.build() applies once the
// document is rendered. Unchanged for a negative scrollY.
std::wstring WithInitialScroll(const std::wstring& html, long scrollY);

// The page's answer to window.__evPlace() (the history bridge, see
// AddHistoryScript): how far it is scrolled and the address of what it
// shows, which a page that renders other files in place (Markdown, RST)
// tells apart from the file it was opened with. The ExecuteScript result
// is untrusted: false unless it is a JSON string of up to 9 digits, '|'
// and an encodeURIComponent()d ASCII address of at most 4096 characters.
bool ParsePlaceReport(const std::wstring& result, long& scrollY, std::wstring& href);
//------------------------------------------------------------------------

#include <string>

//------------------------------------------------------------------------
// Internet shortcuts (.url). The target comes from a file that may have
// been downloaded, and the viewer opens it as soon as the file is
// selected, so only two kinds are followed:
//   - file: URLs naming a local absolute path (returned decoded, UTF-8);
//     file://host/... and file:////host/... are refused, because opening
//     a UNC path makes Windows connect to that host (SMB/WebDAV) and
//     send the user's NTLM credentials;
//   - http: and https: URLs, navigated as before (OfflineMode applies).
// Everything else (javascript:, other protocol handlers, bare paths) is
// refused.
enum class ShortcutTarget { LocalFile, Web, Refused };
ShortcutTarget ClassifyShortcutUrl(const std::string& url, std::string& localPath);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// True when `ext` (".xml") matches [Extensions] ForcedHtmlExt, a regex
// alternation without dots ("xml|xhtml"), case-insensitively. A mask that
// is not a valid regex matches nothing.
bool MatchesExtensionMask(const std::filesystem::path& ext, const std::string& mask);

// Content-Type of a file served through the evh:// scheme (documents on
// network shares or long paths, ForcedHtmlExt documents and their
// subresources). .xml and .xhtml are HTML only when ForcedHtmlExt
// (`forcedHtmlMask`) lists them; otherwise they are XML, so the engine
// shows its XML tree as it does for local files.
std::wstring EvhContentType(const std::filesystem::path& path, const std::string& forcedHtmlMask);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// A [CSV] setting as the CSV loader receives it, inside a JavaScript
// string literal: Encoding as a bare label ([A-Za-z0-9_-], at most 32
// characters), Delimiter as one of "," ";" "|" "tab" (a literal tab
// too), Header as "1", "0" or "auto". Anything else becomes "" (detect),
// or "auto" for Header, so no ini value can break out of the literal.
std::string CsvLoaderSetting(const std::string& key, const std::string& value);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// [Data] FontSize as the data loader's CSS receives it: a whole number of
// pixels from 6 to 72, or 13 (the default) for anything else, so no ini
// value can break out of the <style> it goes into.
int DataFontSize(const std::string& value);

// The data viewer's view classes from [Data] IndentGuides (on unless "0")
// and ShowWhitespace (off unless "1"), and Lister's "Wrap text": "guides",
// "ws", "wrap", those that are on separated by spaces, or empty. A fixed
// alphabet, spliced into loader.html.
std::string DataViewClasses(const std::string& indentGuides, const std::string& showWhitespace,
                            bool wrapText);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// WHATWG encoding label of a Windows ANSI code page (GetACP()), the code
// page Excel reads a CSV file without BOM in; "" when the browser has no
// decoder for it (or it is UTF-8, which is tried anyway).
std::string AnsiCodePageLabel(unsigned codePage);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// [WebView] CleanupOnExit: on unless set to 0 (a missing key is on).
bool CleanupOnExitEnabled(const std::string& value);

// Removes the browser profile (EBWebView) below the WebView2 user data
// folder, unless a browser still uses it: Chromium holds EBWebView\lockfile
// open while it runs, so it cannot be deleted then, and nothing else is
// touched (another Total Commander instance may share the folder). Never
// throws. True when no profile is left. A relative folder is refused: it
// would name a folder below Total Commander's current directory.
bool RemoveBrowserProfile(const std::filesystem::path& userDataFolder);

// The WebView2 user data folder for [WebView] UserDir, already expanded:
// the plugin's folder when it is empty, and relative to the plugin's
// folder when it is relative. Never relative itself: WebView2 and
// RemoveBrowserProfile would resolve it against the current directory,
// which Total Commander keeps on the panel's folder.
std::filesystem::path BrowserUserDataFolder(const std::wstring& expandedUserDir,
                                            const std::filesystem::path& pluginDir);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// [Images] FitToScreen as the image viewer's CSS class: "0" real-size
// (1:1, scrollable), "1" fit-window (scaled to the window, small images
// enlarged), anything else, also a missing key, fit-large (1:1 unless the
// image is larger than the window, then scaled down to fit).
std::string ImageFitClass(const std::string& fitToScreen);

// Whether an SVG document (its first bytes) gives its root <svg> a width
// or height in absolute units, i.e. has a size of its own. Without one
// (none, or only percentages: a viewBox alone) it is drawn to fit the
// window.
bool SvgHasIntrinsicSize(const std::string& head);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// True for a file name Windows maps to a device whatever folder it is in:
// CON, PRN, AUX, NUL, COM0-COM9, LPT0-LPT9 (and COM/LPT with a
// superscript digit), also with an extension or trailing spaces
// ("nul.txt", "COM1 .log"). Writing an attachment of that name would
// write to the device, not to a file.
bool IsReservedDeviceName(std::wstring_view name);
//------------------------------------------------------------------------

//------------------------------------------------------------------------
// A relative path (UTF-8, '/' separators) as the path of a loader URL:
// every byte outside RFC 3986's unreserved set and a few sub-delimiters
// that mean nothing in a path is percent-encoded. '#' and '?' would end
// the path; '&' and '\'' are encoded too, so the result can go into an
// HTML attribute or a JavaScript string as is ("a&amp;b.png" would
// otherwise be read as "a&b.png").
std::wstring PercentEncodeUrlPath(std::string_view utf8);
//------------------------------------------------------------------------
