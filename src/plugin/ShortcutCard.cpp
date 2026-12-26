#include "ShortcutCard.h"

#include <cstdint>
#include <cstdio>
#include <utility>
#include <vector>

//------------------------------------------------------------------------
namespace
{
std::string Escape(const std::string& s)
{
	std::string out;
	out.reserve(s.size());
	for (const char c : s)
	{
		switch (c)
		{
		case '&': out += "&amp;"; break;
		case '<': out += "&lt;"; break;
		case '>': out += "&gt;"; break;
		case '"': out += "&quot;"; break;
		case '\'': out += "&#39;"; break;
		default: out += c;
		}
	}
	return out;
}

std::string Trim(const std::string& s)
{
	const auto first = s.find_first_not_of(" \t\r\n");
	if (first == std::string::npos)
		return "";
	const auto last = s.find_last_not_of(" \t\r\n");
	return s.substr(first, last - first + 1);
}

std::string Lower(std::string s)
{
	for (auto& c : s)
		if (c >= 'A' && c <= 'Z')
			c = static_cast<char>(c - 'A' + 'a');
	return s;
}

int HexDigit(char h)
{
	if (h >= '0' && h <= '9') return h - '0';
	if (h >= 'a' && h <= 'f') return h - 'a' + 10;
	if (h >= 'A' && h <= 'F') return h - 'A' + 10;
	return -1;
}

// Percent-decoding for display ('+' is a space in a query); a malformed
// escape stays as written.
std::string PercentDecode(const std::string& s, bool plusIsSpace)
{
	std::string out;
	for (size_t i = 0; i < s.size(); ++i)
	{
		if (s[i] == '%' && i + 2 < s.size() &&
		    HexDigit(s[i + 1]) >= 0 && HexDigit(s[i + 2]) >= 0)
		{
			out += static_cast<char>(HexDigit(s[i + 1]) * 16 + HexDigit(s[i + 2]));
			i += 2;
		}
		else
			out += plusIsSpace && s[i] == '+' ? ' ' : s[i];
	}
	return out;
}

using Entries = std::vector<std::pair<std::string, std::string>>;

// The [InternetShortcut] section's entries, in file order.
Entries ShortcutEntries(const std::string& text)
{
	Entries entries;
	bool inSection = false;
	size_t pos = 0;
	while (pos <= text.size())
	{
		auto end = text.find('\n', pos);
		if (end == std::string::npos)
			end = text.size();
		const auto line = Trim(text.substr(pos, end - pos));
		pos = end + 1;
		if (line.empty() || line[0] == ';')
			continue;
		if (line[0] == '[')
		{
			inSection = Lower(line) == "[internetshortcut]";
			continue;
		}
		const auto eq = line.find('=');
		if (inSection && eq != std::string::npos)
			entries.emplace_back(Trim(line.substr(0, eq)), Trim(line.substr(eq + 1)));
	}
	return entries;
}

std::string Row(const std::string& label, const std::string& value, bool code = true)
{
	return "<tr><th>" + Escape(label) + "</th><td>" + (code ? "<code>" : "") + Escape(value) +
	       (code ? "</code>" : "") + "</td></tr>";
}

// scheme://[user@]host[:port]/path?query#fragment, for an http(s) URL.
std::string UrlParts(const std::string& url)
{
	const auto schemeEnd = url.find("://");
	if (schemeEnd == std::string::npos)
		return "";
	std::string rest = url.substr(schemeEnd + 3);
	std::string fragment, query;
	if (const auto hash = rest.find('#'); hash != std::string::npos)
	{
		fragment = rest.substr(hash + 1);
		rest.erase(hash);
	}
	if (const auto q = rest.find('?'); q != std::string::npos)
	{
		query = rest.substr(q + 1);
		rest.erase(q);
	}
	const auto slash = rest.find('/');
	std::string authority = rest.substr(0, slash);
	const std::string path = slash == std::string::npos ? "/" : rest.substr(slash);
	std::string user;
	if (const auto at = authority.rfind('@'); at != std::string::npos)
	{
		user = authority.substr(0, at);
		authority.erase(0, at + 1);
	}

	std::string rows;
	rows += Row("Scheme", Lower(url.substr(0, schemeEnd)));
	if (!user.empty())
		rows += Row("User", PercentDecode(user, false));
	rows += Row("Host", authority);
	rows += Row("Path", PercentDecode(path, false));
	if (!fragment.empty())
		rows += Row("Fragment", PercentDecode(fragment, false));
	std::string html = "<h2>Address</h2><table>" + rows + "</table>";

	if (!query.empty())
	{
		std::string params;
		size_t pos = 0;
		while (pos <= query.size())
		{
			auto amp = query.find('&', pos);
			if (amp == std::string::npos)
				amp = query.size();
			const auto pair = query.substr(pos, amp - pos);
			pos = amp + 1;
			if (pair.empty())
				continue;
			const auto eq = pair.find('=');
			params += Row(PercentDecode(pair.substr(0, eq), true),
			              eq == std::string::npos ? "" : PercentDecode(pair.substr(eq + 1), true));
		}
		html += "<h2>Query parameters</h2><table class=\"params\">" + params + "</table>";
	}
	return html;
}

// HotKey: a virtual-key code in the low byte, HOTKEYF_SHIFT (1),
// HOTKEYF_CONTROL (2) and HOTKEYF_ALT (4) in the high byte.
std::string HotkeyName(const std::string& v)
{
	if (v.empty() || v.size() > 5 || v.find_first_not_of("0123456789") != std::string::npos)
		return v;
	const int code = std::stoi(v);
	const int vk = code & 0xFF, mods = code >> 8;
	std::string key;
	if ((vk >= '0' && vk <= '9') || (vk >= 'A' && vk <= 'Z'))
		key = std::string(1, static_cast<char>(vk));
	else if (vk >= 0x70 && vk <= 0x87)
		key = "F" + std::to_string(vk - 0x6F);
	else
		return v;
	return std::string(mods & 2 ? "Ctrl+" : "") + (mods & 4 ? "Alt+" : "") + (mods & 1 ? "Shift+" : "") + key;
}

std::string ShowCommandName(const std::string& v)
{
	if (v == "1") return "normal window";
	if (v == "3") return "maximized";
	if (v == "7") return "minimized";
	return v;
}
} // namespace
//------------------------------------------------------------------------
std::string ShortcutModifiedTime(const std::string& hex)
{
	// 8 bytes of FILETIME, least significant first; Windows writes one or
	// two more bytes after them.
	if (hex.size() < 16)
		return "";
	uint64_t ft = 0;
	for (int i = 7; i >= 0; --i)
	{
		const int hi = HexDigit(hex[2 * i]), lo = HexDigit(hex[2 * i + 1]);
		if (hi < 0 || lo < 0)
			return "";
		ft = (ft << 8) | static_cast<uint64_t>(hi * 16 + lo);
	}
	constexpr uint64_t unixEpoch = 116444736000000000ULL;   // 1970-01-01 in FILETIME
	if (ft < unixEpoch)
		return "";
	const int64_t secs = static_cast<int64_t>((ft - unixEpoch) / 10000000ULL);
	int64_t days = secs / 86400;
	const int64_t daySecs = secs % 86400;
	// Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
	days += 719468;
	const int64_t era = days / 146097;
	const int64_t doe = days - era * 146097;
	const int64_t yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
	const int64_t doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
	const int64_t mp = (5 * doy + 2) / 153;
	const int64_t d = doy - (153 * mp + 2) / 5 + 1;
	const int64_t m = mp < 10 ? mp + 3 : mp - 9;
	const int64_t y = yoe + era * 400 + (m <= 2 ? 1 : 0);
	if (y > 9999)
		return "";
	char buf[32];
	std::snprintf(buf, sizeof buf, "%04d-%02d-%02d %02d:%02d UTC", static_cast<int>(y), static_cast<int>(m),
	              static_cast<int>(d), static_cast<int>(daySecs / 3600), static_cast<int>(daySecs % 3600 / 60));
	return buf;
}
//------------------------------------------------------------------------
std::string ShortcutCardHtml(const std::string& fileName, const std::string& fileText,
                             const std::string& url, ShortcutCardReason reason, bool dark)
{
	const bool web = Lower(url).starts_with("http://") || Lower(url).starts_with("https://");

	std::string notice = reason == ShortcutCardReason::Offline
		? "<strong>Offline mode is on</strong> (<code>[WebView] OfflineMode=1</code> in TCWebView.ini), "
		  "so the page this shortcut points to is not loaded."
		: reason == ShortcutCardReason::Missing
		? "<strong>Not found:</strong> the file this shortcut points to does not exist."
		: reason == ShortcutCardReason::Shortcut
		? "<strong>Not opened:</strong> this shortcut points to another shortcut."
		: reason == ShortcutCardReason::NoViewer
		? "<strong>Not opened:</strong> the viewer cannot read or does not show what this shortcut points to."
		: "<strong>Not opened:</strong> only web pages (http, https) and local files are opened in the viewer.";

	// Only a web address becomes a link: its context menu copies it or
	// sends it to VirusTotal; offline mode cancels a click on it.
	const std::string target = web
		? "<a class=\"url\" href=\"" + Escape(url) + "\">" + Escape(url) + "</a>"
		: "<span class=\"url\">" + Escape(url) + "</span>";

	std::string details;
	for (const auto& [key, value] : ShortcutEntries(fileText))
	{
		const auto k = Lower(key);
		if (k == "url" || value.empty())
			continue;
		if (k == "modified")
		{
			const auto time = ShortcutModifiedTime(value);
			if (!time.empty())
				details += Row("Modified", time, false);
		}
		else if (k == "iconfile")
			details += Row("Icon", value);
		else if (k == "iconindex")
			details += value == "0" ? "" : Row("Icon index", value, false);
		else if (k == "workingdirectory")
			details += Row("Working folder", value);
		else if (k == "showcommand")
			details += Row("Opens as", ShowCommandName(value), false);
		else if (k == "hotkey")
			details += value == "0" ? "" : Row("Hotkey", HotkeyName(value), false);
	}

	const char* css = dark
		? "body{background:#0d1117;color:#e6edf3}.notice{background:#3d2e00;border-color:#6e5600}"
		  "a{color:#4493f8}th{color:#8b949e}code,.url,pre{background:#161b22}details{border-color:#30363d}"
		  "td,th{border-color:#30363d}"
		: "body{background:#fff;color:#1f2328}.notice{background:#fff8c5;border-color:#d4a72c}"
		  "a{color:#0969da}th{color:#59636e}code,.url,pre{background:#f6f8fa}details{border-color:#d1d9e0}"
		  "td,th{border-color:#d1d9e0}";

	return std::string("<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>") + Escape(fileName) +
		"</title><style>"
		"body{margin:0;padding:24px 32px;font:14px/1.5 \"Segoe UI\",sans-serif}"
		"main{max-width:960px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:24px 0 6px}"
		".kind{margin:0 0 16px;opacity:.75}"
		".notice{border:1px solid;border-radius:6px;padding:10px 14px;margin:0 0 16px}"
		".url{display:block;padding:10px 14px;border-radius:6px;font:15px/1.4 Consolas,\"Cascadia Mono\",monospace;"
		"word-break:break-all;user-select:all}"
		"table{border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:4px 16px 4px 0;"
		"border-bottom:1px solid}th{font-weight:600;white-space:nowrap}td{word-break:break-all}"
		"code{font-family:Consolas,\"Cascadia Mono\",monospace;padding:1px 4px;border-radius:4px}"
		"details{margin-top:24px;border-top:1px solid;padding-top:8px}summary{cursor:pointer}"
		"pre{padding:10px 14px;border-radius:6px;white-space:pre-wrap;word-break:break-all;"
		"font:13px/1.45 Consolas,\"Cascadia Mono\",monospace}"
		+ css + "</style></head><body><main>"
		"<h1>" + Escape(fileName) + "</h1><p class=\"kind\">Internet shortcut</p>"
		"<p class=\"notice\">" + notice + "</p>" + target +
		(web ? UrlParts(url) : "") +
		(details.empty() ? "" : "<h2>Shortcut</h2><table>" + details + "</table>") +
		"<details><summary>File as written</summary><pre>" + Escape(fileText) + "</pre></details>"
		"</main></body></html>";
}
//------------------------------------------------------------------------
