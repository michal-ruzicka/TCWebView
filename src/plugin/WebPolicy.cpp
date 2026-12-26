#include "WebPolicy.h"

#include <cctype>
#include <regex>
#include <string_view>
#include <utility>

//------------------------------------------------------------------------
// Local = never leaves the machine:
//   - about:/data:/blob:  engine-internal pages and inline payloads
//     (NavigateToString documents, base64-embedded EML/MHT resources,
//     script-created blob workers);
//   - evh:                the plugin's WebView2 custom scheme, the
//     evh://local.example host-side file serving (UNC shares, long paths,
//     ForcedHtmlExt);
//   - http(s)://assets.example and http(s)://local.example — the fixed
//     virtual hosts registered by ProcessorInterface::mapDomains;
//   - http(s)://lister.example — WebView2Backend's virtual host for
//     oversized (past NavigateToString's 2 MB cap) loader HTML served
//     from a temp file (see WebView2Backend.cpp).
// Everything else (remote http/https authorities, file:, ftp:, ws:, ...)
// is non-local; URIs without a parsable scheme fail closed.
//
// Only ASCII delimiters are inspected and compared against ASCII
// literals, so the narrow overload is authoritative and the wide one is
// a byte-widening of it (scheme/authority characters are ASCII by
// definition; other characters cannot affect the parse).
namespace
{
std::string asciiLower(std::string s)
{
	for (auto& c : s)
		if (c >= 'A' && c <= 'Z')
			c += 'a' - 'A';
	return s;
}
}
//------------------------------------------------------------------------
bool IsLocalUri(const std::string& uri)
{
	// scheme = leading run up to ':' (URI schemes are "ALPHA *( ALPHA /
	// DIGIT / + / - / . )" and case-insensitive)
	const auto colon = uri.find(':');
	if (colon == std::string::npos || colon == 0)
		return false;
	for (size_t i = 0; i < colon; ++i)
	{
		const char c = uri[i];
		const bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
			(i > 0 && ((c >= '0' && c <= '9') || c == '+' || c == '-' || c == '.'));
		if (!ok)
			return false;
	}

	const auto scheme = asciiLower(uri.substr(0, colon));
	if (scheme == "about" || scheme == "data" || scheme == "blob" || scheme == "evh")
		return true;
	if (scheme != "http" && scheme != "https")
		return false;

	// authority = between "://" and the first '/', '?' or '#'
	if (uri.size() < colon + 3 || uri[colon + 1] != '/' || uri[colon + 2] != '/')
		return false;
	const auto start = colon + 3;
	const auto end = uri.find_first_of("/?#", start);
	auto host = asciiLower(uri.substr(start, end == std::string::npos ? std::string::npos : end - start));

	// Be lenient about an explicit default port ("host:80")
	const auto portPos = host.find(':');
	if (portPos != std::string::npos)
		host.resize(portPos);

	return host == "assets.example" || host == "local.example" || host == "lister.example";
}
//------------------------------------------------------------------------
bool IsLocalUri(const std::wstring& uri)
{
	std::string narrow;
	narrow.reserve(uri.size());
	for (wchar_t c : uri)
		narrow.push_back(static_cast<char>(c));
	return IsLocalUri(narrow);
}
//------------------------------------------------------------------------
std::optional<unsigned> RequiredHostGrant(std::wstring_view command)
{
	if (command == L"CMD_KEY" || command == L"CMD_TAB" || command == L"CMD_ZOOM" ||
	    command == L"CMD_AUTO_ENCODING" || command == L"CMD_AUTO_ENCODING_REPORT" ||
	    command == L"CMD_ENCODING_APPLY_FAILED" || command == L"CMD_HISTORY")
		return HostCommand::None;
	if (command == L"CMD_READFILE")
		return HostCommand::ReadFile;
	if (command == L"CMD_MENU")
		return HostCommand::ShellMenu;
	if (command == L"CMD_SAVE" || command == L"CMD_SAVEALL")
		return HostCommand::SaveAttachment;
	if (command == L"CMD_FILEMENU")
		return HostCommand::FileMenu;
	return std::nullopt;
}
//------------------------------------------------------------------------
bool IsLoaderDocumentUri(std::wstring_view sourceUri)
{
	std::string lower;
	lower.reserve(sourceUri.size());
	for (wchar_t c : sourceUri)
	{
		if (c > 0x7F)
			return false;
		lower.push_back(static_cast<char>(c >= L'A' && c <= L'Z' ? c - L'A' + L'a' : c));
	}
	if (lower == "about:blank" || lower.starts_with("data:"))
		return true;
	// http(s)://lister.example/<temp loader>; the host must match exactly
	for (const std::string_view prefix : { "http://lister.example/", "https://lister.example/" })
		if (lower.starts_with(prefix))
			return true;
	return false;
}
//------------------------------------------------------------------------
bool IsHostCommandGranted(std::wstring_view command, unsigned granted)
{
	const auto need = RequiredHostGrant(command);
	return need && (granted & *need) == *need;
}
//------------------------------------------------------------------------
bool IsHostCommandAllowed(std::wstring_view command, std::wstring_view sourceUri, unsigned granted)
{
	const auto need = RequiredHostGrant(command);
	if (!need)
		return false;
	if (*need == HostCommand::None)
		return true;
	return (granted & *need) == *need && IsLoaderDocumentUri(sourceUri);
}
//------------------------------------------------------------------------
std::optional<int> ParseBridgeInt(std::wstring_view text)
{
	if (text.empty() || text.size() > 9)
		return std::nullopt;
	int value = 0;
	for (wchar_t c : text)
	{
		if (c < L'0' || c > L'9')
			return std::nullopt;
		value = value * 10 + (c - L'0');
	}
	return value;
}
//------------------------------------------------------------------------
std::optional<double> ParseBridgeDouble(std::wstring_view text)
{
	// [digits][.digits], at least one digit; no sign, exponent or locale.
	if (text.empty() || text.size() > 32)
		return std::nullopt;
	double value = 0.0, scale = 1.0;
	bool dot = false, digit = false;
	for (wchar_t c : text)
	{
		if (c == L'.' && !dot)
		{
			dot = true;
			continue;
		}
		if (c < L'0' || c > L'9')
			return std::nullopt;
		digit = true;
		if (dot)
		{
			scale /= 10.0;
			value += (c - L'0') * scale;
		}
		else
			value = value * 10.0 + (c - L'0');
	}
	if (!digit)
		return std::nullopt;
	return value;
}
//------------------------------------------------------------------------
bool IsCharsetLabel(std::wstring_view tag)
{
	if (tag.empty() || tag.size() > 40)
		return false;
	for (wchar_t c : tag)
	{
		const bool ok = (c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') ||
			c == L'-' || c == L'_' || c == L'.' || c == L':';
		if (!ok)
			return false;
	}
	return true;
}
//------------------------------------------------------------------------
bool IsDirectChildOf(const std::filesystem::path& dir, const std::filesystem::path& candidate)
{
	for (const auto& part : candidate)
		if (part == L"." || part == L"..")
			return false;
	const auto name = candidate.filename();
	const auto parent = candidate.parent_path();
	if (dir.empty() || name.empty() || parent.empty())
		return false;
	auto fold = [](const std::filesystem::path& p)
	{
		std::wstring s = p.wstring();
		for (auto& c : s)
		{
			if (c == L'/')
				c = L'\\';
			if (c >= L'A' && c <= L'Z')
				c = static_cast<wchar_t>(c - L'A' + L'a');
		}
		while (s.size() > 1 && (s.back() == L'\\' || s.back() == L'/'))
			s.pop_back();
		return s;
	};
	return fold(parent) == fold(dir);
}
//------------------------------------------------------------------------
namespace
{
template <typename Char>
std::optional<std::filesystem::path> ResolveBelow(const std::filesystem::path& folder,
                                                  const std::basic_string<Char>& relative)
{
	if (folder.empty())
		return std::nullopt;
	std::filesystem::path result = folder;
	std::basic_string<Char> part;
	auto flush = [&]() -> bool
	{
		if (part.size() == 2 && part[0] == Char('.') && part[1] == Char('.'))
			return false;
		if (!part.empty() && !(part.size() == 1 && part[0] == Char('.')))
			result /= std::filesystem::path(part);
		part.clear();
		return true;
	};
	for (Char c : relative)
	{
		if (c == Char(0))
			return std::nullopt;
		// drive letters and NTFS streams; a legal file name character elsewhere
		if (c == Char(':'))
			return std::nullopt;
		if (c == Char('/') || c == Char('\\'))
		{
			if (!flush())
				return std::nullopt;
		}
		else
			part += c;
	}
	if (!flush())
		return std::nullopt;
	return result;
}
}
//------------------------------------------------------------------------
std::optional<std::filesystem::path> ResolveBelowFolder(const std::filesystem::path& folder,
                                                        const std::wstring& relative)
{
	return ResolveBelow(folder, relative);
}
//------------------------------------------------------------------------
std::optional<std::filesystem::path> ResolveBelowFolder(const std::filesystem::path& folder,
                                                        const std::string& relative)
{
	return ResolveBelow(folder, relative);
}
//------------------------------------------------------------------------
std::wstring HtmlEscape(std::wstring_view text)
{
	std::wstring out;
	out.reserve(text.size());
	for (wchar_t c : text)
	{
		switch (c)
		{
		case L'&': out += L"&amp;"; break;
		case L'<': out += L"&lt;"; break;
		case L'>': out += L"&gt;"; break;
		case L'"': out += L"&quot;"; break;
		case L'\'': out += L"&#39;"; break;
		case L'`': out += L"&#96;"; break;
		default: out += c;
		}
	}
	return out;
}
//------------------------------------------------------------------------
std::wstring JsStringLiteral(std::wstring_view text)
{
	static const wchar_t hex[] = L"0123456789abcdef";
	std::wstring out = L"\"";
	for (wchar_t c : text)
	{
		const unsigned u = static_cast<unsigned>(c);
		// Quotes, backslash, everything an HTML parser could act on, and the
		// line terminators JavaScript does not allow in a literal.
		if (u < 0x20 || c == L'"' || c == L'\'' || c == L'\\' || c == L'<' || c == L'>' || c == L'&' ||
		    c == L'`' || u == 0x2028 || u == 0x2029)
		{
			out += L"\\u";
			for (int shift = 12; shift >= 0; shift -= 4)
				out += hex[(u >> shift) & 0xF];
		}
		else
			out += c;
	}
	out += L'"';
	return out;
}
//------------------------------------------------------------------------
std::wstring OfflineBrowserArguments()
{
	return L"--host-resolver-rules=\"MAP * ~NOTFOUND\""
	       L" --proxy-server=\"127.0.0.1:9\" --proxy-bypass-list=\"<-loopback>\""
	       L" --force-webrtc-ip-handling-policy=disable_non_proxied_udp"
	       L" --webrtc-ip-handling-policy=disable_non_proxied_udp";
}
//------------------------------------------------------------------------
bool OfflineLinksInBrowserEnabled(const std::string& value)
{
	const auto first = value.find_first_not_of(" \t");
	return first == std::string::npos || value[first] != '0';
}
//------------------------------------------------------------------------
bool IsLinkForDefaultBrowser(const std::wstring& uri, bool userInitiated, bool redirected)
{
	if (!userInitiated || redirected || uri.empty() || uri.size() > 2048)
		return false;
	// ShellExecute gets the URL as it is: nothing a shell or a protocol
	// handler could read as a second argument.
	for (const wchar_t c : uri)
		if (c <= L' ' || c >= 0x7F || c == L'"' || c == L'\\')
			return false;

	// Plain ASCII by now, so each character narrows as it is.
	std::string narrow;
	narrow.reserve(uri.size());
	for (const wchar_t c : uri)
		narrow.push_back(static_cast<char>(c));
	const auto colon = narrow.find(':');
	if (colon == std::string::npos)
		return false;
	const std::string scheme = asciiLower(narrow.substr(0, colon));
	if (scheme != "http" && scheme != "https")
		return false;
	if (narrow.compare(colon, 3, "://") != 0)
		return false;
	const auto start = colon + 3;
	const auto end = narrow.find_first_of("/?#", start);
	if (end == start || start >= narrow.size())
		return false;
	return !IsLocalUri(narrow);
}
//------------------------------------------------------------------------
bool IsPageLink(const std::filesystem::path& extension)
{
	static const char* const kShown[] = { ".htm", ".html", ".xhtml", ".xht", ".shtml" };
	const std::string ext = asciiLower(extension.string());
	for (const char* shown : kShown)
		if (ext == shown)
			return true;
	return false;
}
//------------------------------------------------------------------------
std::wstring LinkFragment(const std::wstring& uri)
{
	const auto hash = uri.find(L'#');
	if (hash == std::wstring::npos)
		return {};
	std::wstring fragment = uri.substr(hash + 1);
	if (fragment.empty() || fragment.size() > 200)
		return {};
	for (const wchar_t c : fragment)
	{
		const bool ok = (c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') ||
			std::wstring_view(L"-._~!$&'()*+,;=:@/?%").find(c) != std::wstring_view::npos;
		if (!ok)
			return {};
	}
	return fragment;
}
//------------------------------------------------------------------------
namespace
{
// `html` with `script` right after its <head> tag; unchanged without one.
std::wstring SpliceAfterHead(const std::wstring& html, const std::wstring& script)
{
	// "<head>" or "<head ...>", ASCII case-insensitive.
	for (size_t at = 0; (at = html.find(L'<', at)) != std::wstring::npos; ++at)
	{
		if (html.size() < at + 6)
			break;
		std::wstring tag = html.substr(at + 1, 4);
		for (auto& c : tag)
			if (c >= L'A' && c <= L'Z')
				c += L'a' - L'A';
		const wchar_t next = html[at + 5];
		if (tag != L"head" || (next != L'>' && next != L' ' && next != L'\t' && next != L'\r' && next != L'\n'))
			continue;
		const auto end = html.find(L'>', at);
		if (end == std::wstring::npos)
			break;
		return html.substr(0, end + 1) + L"<script>" + script + L"</script>" + html.substr(end + 1);
	}
	return html;
}
} // namespace
//------------------------------------------------------------------------
std::wstring WithInitialHash(const std::wstring& html, const std::wstring& fragment)
{
	if (fragment.empty())
		return html;
	return SpliceAfterHead(html, L"window.__evInitialHash = " + JsStringLiteral(fragment) + L";");
}
//------------------------------------------------------------------------
std::wstring WithInitialScroll(const std::wstring& html, long scrollY)
{
	if (scrollY < 0)
		return html;
	return SpliceAfterHead(html, L"window.__evInitialScroll = " + std::to_wstring(scrollY) + L";");
}
//------------------------------------------------------------------------
bool ParsePlaceReport(const std::wstring& result, long& scrollY, std::wstring& href)
{
	scrollY = -1;
	href.clear();
	// ExecuteScript's JSON: a string literal, "<digits>|<encodeURIComponent(href)>",
	// whose characters need no JSON escape.
	if (result.size() < 4 || result.front() != L'"' || result.back() != L'"')
		return false;
	const std::wstring body = result.substr(1, result.size() - 2);
	const auto bar = body.find(L'|');
	if (bar == 0 || bar == std::wstring::npos || bar > 9)
		return false;
	long y = 0;
	for (size_t i = 0; i < bar; ++i)
	{
		if (body[i] < L'0' || body[i] > L'9')
			return false;
		y = y * 10 + (body[i] - L'0');
	}
	const auto hexVal = [](wchar_t h) -> int {
		if (h >= L'0' && h <= L'9') return h - L'0';
		if (h >= L'a' && h <= L'f') return h - L'a' + 10;
		if (h >= L'A' && h <= L'F') return h - L'A' + 10;
		return -1;
	};
	std::wstring decoded;
	for (size_t i = bar + 1; i < body.size(); ++i)
	{
		wchar_t c = body[i];
		if (c == L'%')
		{
			if (i + 2 >= body.size())
				return false;
			const int hi = hexVal(body[i + 1]), lo = hexVal(body[i + 2]);
			if (hi < 0 || lo < 0)
				return false;
			c = static_cast<wchar_t>((hi << 4) | lo);
			i += 2;
			// A page URL is ASCII (the engine percent-encodes the rest).
			if (c < 0x21 || c > 0x7E)
				return false;
		}
		else if (!((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') ||
		           std::wstring_view(L"-_.!~*'()").find(c) != std::wstring_view::npos))
			return false;
		decoded += c;
	}
	if (decoded.size() > 4096)
		return false;
	scrollY = y;
	href = std::move(decoded);
	return true;
}
//------------------------------------------------------------------------
ShortcutTarget ClassifyShortcutUrl(const std::string& url, std::string& localPath)
{
	localPath.clear();
	const auto colon = url.find(':');
	if (colon == std::string::npos)
		return ShortcutTarget::Refused;
	const std::string scheme = asciiLower(url.substr(0, colon));
	if (scheme == "http" || scheme == "https")
		return url.compare(colon, 3, "://") == 0 ? ShortcutTarget::Web : ShortcutTarget::Refused;
	if (scheme != "file")
		return ShortcutTarget::Refused;

	// file:///C:/x, file:/C:/x, file:///home/x; anything with an authority
	// (file://host/x) or an empty one followed by a share (file:////host/x)
	// is a network path.
	std::string rest = url.substr(colon + 1);
	if (rest.starts_with("///"))
		rest.erase(0, 2);           // keep one '/'
	else if (rest.starts_with("//"))
		return ShortcutTarget::Refused;
	if (rest.starts_with("//"))
		return ShortcutTarget::Refused;

	std::string decoded;
	for (size_t i = 0; i < rest.size(); ++i)
	{
		char c = rest[i];
		if (c == '%')
		{
			auto hex = [](char h) -> int
			{
				if (h >= '0' && h <= '9') return h - '0';
				if (h >= 'a' && h <= 'f') return h - 'a' + 10;
				if (h >= 'A' && h <= 'F') return h - 'A' + 10;
				return -1;
			};
			if (i + 2 >= rest.size() || hex(rest[i + 1]) < 0 || hex(rest[i + 2]) < 0)
				return ShortcutTarget::Refused;
			c = static_cast<char>(hex(rest[i + 1]) * 16 + hex(rest[i + 2]));
			i += 2;
		}
		if (c == '\0')
			return ShortcutTarget::Refused;
		decoded += c;
	}
	if (decoded.find('?') != std::string::npos || decoded.find('#') != std::string::npos)
		decoded = decoded.substr(0, decoded.find_first_of("?#"));

	// "/C:/x" -> "C:\x"; nothing else is a local absolute path.
	if (decoded.size() >= 4 && decoded[0] == '/' && std::isalpha(static_cast<unsigned char>(decoded[1])) &&
	    decoded[2] == ':' && (decoded[3] == '/' || decoded[3] == '\\'))
		decoded.erase(0, 1);
	else
		return ShortcutTarget::Refused;
	for (auto& c : decoded)
		if (c == '/')
			c = '\\';
	localPath = decoded;
	return ShortcutTarget::LocalFile;
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
bool MatchesExtensionMask(const std::filesystem::path& ext, const std::string& mask)
{
	if (mask.empty())
		return false;
	try
	{
		return std::regex_match(asciiLower(ext.string()),
			std::regex("\\.(" + mask + ")", std::regex_constants::icase));
	}
	catch (const std::regex_error&)
	{
		return false;
	}
}
//------------------------------------------------------------------------
std::wstring EvhContentType(const std::filesystem::path& path, const std::string& forcedHtmlMask)
{
	const std::string ext = asciiLower(path.extension().string());
	if (ext == ".html" || ext == ".htm")
		return L"text/html";
	if (ext == ".xml" || ext == ".xhtml")
	{
		if (MatchesExtensionMask(path.extension(), forcedHtmlMask))
			return L"text/html";
		return ext == ".xml" ? L"application/xml" : L"application/xhtml+xml";
	}
	static const std::pair<const char*, const wchar_t*> types[] = {
		{ ".css", L"text/css" }, { ".js", L"text/javascript" }, { ".mjs", L"text/javascript" },
		{ ".json", L"application/json" }, { ".png", L"image/png" }, { ".jpg", L"image/jpeg" },
		{ ".jpeg", L"image/jpeg" }, { ".gif", L"image/gif" }, { ".svg", L"image/svg+xml" },
		{ ".webp", L"image/webp" }, { ".ico", L"image/x-icon" }, { ".bmp", L"image/bmp" },
		{ ".woff", L"font/woff" }, { ".woff2", L"font/woff2" }, { ".ttf", L"font/ttf" },
		{ ".otf", L"font/otf" }, { ".txt", L"text/plain" }, { ".pdf", L"application/pdf" },
	};
	for (const auto& [e, type] : types)
		if (ext == e)
			return type;
	return L"application/octet-stream";
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::string CsvLoaderSetting(const std::string& key, const std::string& value)
{
	if (key == "Encoding")
	{
		if (value.size() > 32)
			return "";
		for (const char c : value)
			if (!std::isalnum(static_cast<unsigned char>(c)) && c != '-' && c != '_')
				return "";
		return value;
	}
	if (key == "Delimiter")
	{
		if (value == "," || value == ";" || value == "|")
			return value;
		if (value == "\t" || asciiLower(value) == "tab")
			return "tab";
		return "";
	}
	if (key == "Header")
		return value == "1" || value == "0" ? value : "auto";
	return "";
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
int DataFontSize(const std::string& value)
{
	constexpr int fallback = 13;
	const auto first = value.find_first_not_of(" \t");
	if (first == std::string::npos)
		return fallback;
	const auto last = value.find_last_not_of(" \t");
	const auto digits = value.substr(first, last - first + 1);
	if (digits.empty() || digits.size() > 2)
		return fallback;
	for (const char c : digits)
		if (c < '0' || c > '9')
			return fallback;
	const int size = std::stoi(digits);
	return size >= 6 && size <= 72 ? size : fallback;
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::string DataViewClasses(const std::string& indentGuides, const std::string& showWhitespace,
                            bool wrapText)
{
	auto first = [](const std::string& v)
	{
		const auto at = v.find_first_not_of(" \t");
		return at == std::string::npos ? '\0' : v[at];
	};
	std::string classes;
	if (first(indentGuides) != '0')
		classes = "guides";
	if (first(showWhitespace) == '1')
		classes += classes.empty() ? "ws" : " ws";
	if (wrapText)
		classes += classes.empty() ? "wrap" : " wrap";
	return classes;
}
//------------------------------------------------------------------------
std::string AnsiCodePageLabel(unsigned codePage)
{
	switch (codePage)
	{
	case 874: return "windows-874";
	case 932: return "shift_jis";
	case 936: return "gbk";
	case 949: return "euc-kr";
	case 950: return "big5";
	default:
		if (codePage >= 1250 && codePage <= 1258)
			return "windows-" + std::to_string(codePage);
		return "";
	}
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
bool CleanupOnExitEnabled(const std::string& value)
{
	const auto first = value.find_first_not_of(" \t");
	return first == std::string::npos || value[first] != '0';
}
//------------------------------------------------------------------------
bool RemoveBrowserProfile(const std::filesystem::path& userDataFolder)
{
	namespace fs = std::filesystem;
	if (!userDataFolder.is_absolute())
		return false;
	std::error_code ec;
	const auto profile = userDataFolder / L"EBWebView";
	if (!fs::exists(profile, ec))
		return !ec;
	const auto lock = profile / L"lockfile";
	if (fs::exists(lock, ec) && !fs::remove(lock, ec))
		return false;	// a browser process still uses the profile
	fs::remove_all(profile, ec);
	return !ec && !fs::exists(profile, ec);
}
//------------------------------------------------------------------------
std::filesystem::path BrowserUserDataFolder(const std::wstring& expandedUserDir,
                                            const std::filesystem::path& pluginDir)
{
	if (expandedUserDir.find_first_not_of(L" \t") == std::wstring::npos)
		return pluginDir;
	const std::filesystem::path folder(expandedUserDir);
	return folder.is_absolute() ? folder : pluginDir / folder;
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::string ImageFitClass(const std::string& fitToScreen)
{
	const auto first = fitToScreen.find_first_not_of(" \t");
	const auto value = first == std::string::npos ? std::string() : fitToScreen.substr(first, 1);
	if (value == "0")
		return "real-size";
	if (value == "1")
		return "fit-window";
	return "fit-large";
}
//------------------------------------------------------------------------
bool SvgHasIntrinsicSize(const std::string& head)
{
	// The root element: the first "<svg" (or "<prefix:svg") start tag.
	static const std::regex root(R"(<(?:[A-Za-z_][\w.-]*:)?svg[\s>/])");
	std::smatch m;
	if (!std::regex_search(head, m, root))
		return false;
	const auto start = static_cast<size_t>(m.position(0));
	const auto end = head.find('>', start);
	if (end == std::string::npos)
		return false;
	const std::string tag = head.substr(start, end - start);
	// width="12", height='3.5cm', width="10px" - not "100%" or "auto".
	static const std::regex sized(
		R"([\s](?:width|height)\s*=\s*["']\s*[0-9]*\.?[0-9]+\s*(?:px|pt|pc|cm|mm|in|em|ex)?\s*["'])");
	return std::regex_search(tag, sized);
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::wstring BuildThemeSwapScript(const std::vector<std::pair<std::wstring, std::wstring>>& sheets, bool dark)
{
	std::wstring list;
	for (const auto& [light, darkSheet] : sheets)
		list += (list.empty() ? L"" : L",") + (L"[" + JsStringLiteral(light) + L"," + JsStringLiteral(darkSheet) + L"]");
	return L"(() => {"
	       L"const dark = " + std::wstring(dark ? L"true" : L"false") + L";"
	       L"const sheets = [" + list + L"];"
	       L"const norm = u => { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } };"
	       L"for (const link of document.querySelectorAll('link[rel~=\"stylesheet\"]'))"
	       L" for (const [light, darkSheet] of sheets)"
	       L"  if (norm(link.href) === norm(dark ? light : darkSheet)) { link.href = dark ? darkSheet : light; break; }"
	       L"window.__IS_DARK__ = dark;"
	       L"document.dispatchEvent(new CustomEvent('ev-theme', { detail: { dark } }));"
	       L"})();";
}
//------------------------------------------------------------------------
bool IsReservedDeviceName(std::wstring_view name)
{
	std::wstring_view base = name.substr(0, name.find(L'.'));
	while (!base.empty() && base.back() == L' ')
		base.remove_suffix(1);
	std::wstring upper;
	for (wchar_t c : base)
		upper += (c >= L'a' && c <= L'z') ? static_cast<wchar_t>(c - L'a' + L'A') : c;
	if (upper == L"CON" || upper == L"PRN" || upper == L"AUX" || upper == L"NUL")
		return true;
	if (upper.size() != 4 || (upper.compare(0, 3, L"COM") != 0 && upper.compare(0, 3, L"LPT") != 0))
		return false;
	const wchar_t digit = upper[3];
	return (digit >= L'0' && digit <= L'9') || digit == L'\u00B9' || digit == L'\u00B2' || digit == L'\u00B3';
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::wstring PercentEncodeUrlPath(std::string_view utf8)
{
	static const wchar_t hex[] = L"0123456789ABCDEF";
	static const std::string_view kept = "-_.~/:@!$()*+,;=";
	std::wstring out;
	out.reserve(utf8.size() * 3);
	for (unsigned char c : utf8)
	{
		if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
		    kept.find(static_cast<char>(c)) != std::string_view::npos)
		{
			out += static_cast<wchar_t>(c);
		}
		else
		{
			out += L'%';
			out += hex[c >> 4];
			out += hex[c & 0xF];
		}
	}
	return out;
}
//------------------------------------------------------------------------
