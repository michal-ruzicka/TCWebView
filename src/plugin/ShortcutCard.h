#pragma once

#include <string>

//------------------------------------------------------------------------
// The page shown for an internet shortcut (.url) whose target the viewer
// does not open: a web page while [WebView] OfflineMode is on, or a
// target ClassifyShortcutUrl refuses (another scheme, a network path), a
// file that is missing, another shortcut, or one nothing here shows.
// It names the shortcut, says why the target is not shown, gives the URL
// (a link only for http and https, so it can be copied or sent to
// VirusTotal from the context menu; offline mode cancels a click), takes
// a web URL apart (host, path, decoded query parameters), lists what else
// the file says (modification time, icon, ...) and the file as written.
//
// Portable and self-contained: everything from the file is HTML-escaped,
// the page has inline styles only and no script. UTF-8 in and out.
//------------------------------------------------------------------------
enum class ShortcutCardReason
{
	Offline,
	Refused,
	Missing,	// a local file that is not there
	Shortcut,	// another shortcut, which could lead back to this one
	NoViewer,	// a local file or folder nothing in the plugin reads or shows
};

std::string ShortcutCardHtml(const std::string& fileName, const std::string& fileText,
                             const std::string& url, ShortcutCardReason reason, bool dark);

// The [InternetShortcut] Modified value (a little-endian FILETIME in hex)
// as "YYYY-MM-DD HH:MM UTC"; empty when it is not one.
std::string ShortcutModifiedTime(const std::string& hex);
//------------------------------------------------------------------------
