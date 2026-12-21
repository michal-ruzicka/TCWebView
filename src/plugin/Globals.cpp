#include "Globals.h"
#include "Platform.h"
#include "WebPolicy.h"

#include <fstream>
#include <sstream>
#include <format>
#include <algorithm>

std::map<void*, std::shared_ptr<IWebView>> gs_Views;
HINSTANCE gs_PluginInstance;
bool gs_IsDarkMode;
bool gs_WrapText;
bool gs_ForceShow = false;
std::map<const ProcessorInterface*, double> gs_ZoomFactor;
std::vector<std::wstring> gs_tempFiles;
std::map<void*, bool> gs_QuickView;
//------------------------------------------------------------------------
// wchar_t is a UTF-16 code unit here. std::codecvt_utf8<wchar_t> treats it
// as UCS-2: a character outside the BMP (an emoji in a file name or an
// ini value) became two invalid 3-byte sequences one way and a
// std::range_error the other, and invalid UTF-8 threw as well. Windows'
// own conversion handles surrogate pairs and replaces invalid input
// with U+FFFD instead of throwing.
std::string to_utf8(const std::wstring& in)
{
	if (in.empty())
		return {};
	const int n = WideCharToMultiByte(CP_UTF8, 0, in.data(), static_cast<int>(in.size()), nullptr, 0, nullptr, nullptr);
	std::string out(n > 0 ? n : 0, '\0');
	if (n > 0)
		WideCharToMultiByte(CP_UTF8, 0, in.data(), static_cast<int>(in.size()), out.data(), n, nullptr, nullptr);
	return out;
}
//------------------------------------------------------------------------
std::wstring to_utf16(const std::string& in)
{
	if (in.empty())
		return {};
	const int n = MultiByteToWideChar(CP_UTF8, 0, in.data(), static_cast<int>(in.size()), nullptr, 0);
	std::wstring out(n > 0 ? n : 0, L'\0');
	if (n > 0)
		MultiByteToWideChar(CP_UTF8, 0, in.data(), static_cast<int>(in.size()), out.data(), n);
	return out;
}
//------------------------------------------------------------------------
int to_int(const std::string& in)
{
    return atoi(in.c_str());
}
//------------------------------------------------------------------------
std::wstring ReplaceAll(const std::wstring& in, const std::wstring& from, const std::wstring& to)
{
	if (from.empty())
		return in;
	std::wstring out;
	out.reserve(in.size());
	size_t pos = 0;
	for (;;)
	{
		const size_t hit = in.find(from, pos);
		if (hit == std::wstring::npos)
		{
			out.append(in, pos, std::wstring::npos);
			break;
		}
		out.append(in, pos, hit - pos);
		out.append(to);
		pos = hit + from.size();
	}
	return out;
}
//------------------------------------------------------------------------
void RemoveTempFiles()
{
    // Runs at unload: a file still open or already gone must not throw.
    // An entry may be a folder (Windows: the session's folder below %TEMP%).
    std::error_code ec;
    for (const auto& path : gs_tempFiles)
        fs::remove_all(path, ec);
    gs_tempFiles.clear();
}
//------------------------------------------------------------------------
namespace
{
// A configuration file is usable when it parses into at least one section.
// An absent, unreadable or section-less file (empty file, comments only) is
// not usable: it would leave the plugin claiming no file types at all.
bool LoadIniFile(const fs::path& path, mINI::INIStructure& ini)
{
    std::error_code ec;
    if (!fs::exists(path, ec))
        return false;

    // A path, not a string: on Windows a narrow string is read in the ANSI
    // code page, and a profile folder with non-ASCII letters would fail.
    mINI::INIFile file(path);
    if (!file.read(ini))
        return false;

    return ini.size() > 0;
}
} // anonymous namespace
//------------------------------------------------------------------------
namespace
{
fs::path gs_tcIniDir;
}
//------------------------------------------------------------------------
void SetTcIniDir(const fs::path& dir)
{
    gs_tcIniDir = dir;
}
//------------------------------------------------------------------------
std::vector<fs::path> ConfigCandidates(const fs::path& tcIniDir, const fs::path& appData, const fs::path& pluginDir)
{
    std::vector<fs::path> out;
    // Only absolute folders: a relative one would resolve against Total
    // Commander's current folder, which the viewed files decide.
    if (tcIniDir.is_absolute())
        out.push_back(tcIniDir / INI_NAME);
    if (appData.is_absolute())
        out.push_back(appData / L"GHISLER" / INI_NAME);
    if (!pluginDir.empty())
        out.push_back(pluginDir / INI_NAME);
    return out;
}
//------------------------------------------------------------------------
fs::path ResolveConfigSource(const std::vector<fs::path>& candidates)
{
    for (const auto& candidate : candidates)
    {
        mINI::INIStructure probe;
        if (LoadIniFile(candidate, probe))
            return candidate;
    }
    return {};
}
//------------------------------------------------------------------------
void AddMissingSections(mINI::INIStructure& config, const mINI::INIStructure& sample)
{
    for (const auto& [section, values] : sample)
        if (!config.has(section))
            config[section] = values;
}
//------------------------------------------------------------------------
const mINI::INIStructure& SampleSettings()
{
    static const mINI::INIStructure sample = []
    {
        mINI::INIStructure s;
        LoadIniFile(fs::path(GetModulePath()) / INI_SAMPLE_NAME, s);
        return s;
    }();
    return sample;
}
//------------------------------------------------------------------------
mINI::INIStructure& GlobalSettings()
{
    static mINI::INIStructure ini;
    static bool loaded = false;

    if (!loaded)
    {
        loaded = true;

        const auto pluginDir = fs::path(GetModulePath());
        fs::path appData;
        if (const DWORD n = GetEnvironmentVariableW(L"APPDATA", nullptr, 0))
        {
            std::wstring v(n, L'\0');
            const DWORD got = GetEnvironmentVariableW(L"APPDATA", v.data(), n);
            if (got > 0 && got < n)
            {
                v.resize(got);
                appData = v;
            }
        }
        const fs::path config = ResolveConfigSource(ConfigCandidates(gs_tcIniDir, appData, pluginDir));
        if (!config.empty())
            LoadIniFile(config, ini);

        AddMissingSections(ini, SampleSettings());

        if (!ini["WebView"].has("UserDir"))
            ini["WebView"]["UserDir"] = to_utf8(pluginDir.wstring());
    }

    return ini;
}
//------------------------------------------------------------------------
std::wstring ExtendedLengthForm(const std::wstring& absolute, size_t limit)
{
	if (absolute.size() < limit || absolute.starts_with(L"\\\\?\\") || absolute.starts_with(L"\\\\.\\"))
		return absolute;
	if (absolute.starts_with(L"\\\\"))                 // \\server\share\...
		return L"\\\\?\\UNC\\" + absolute.substr(2);
	if (absolute.size() >= 3 && absolute[1] == L':' && absolute[2] == L'\\')
		return L"\\\\?\\" + absolute;               // C:\...
	return absolute;
}
//------------------------------------------------------------------------
std::string ReadFile(const fs::path& path)  // presumed to be utf-8
{
    std::ifstream t(ForFileApi(path));
    std::stringstream buffer;
    buffer << t.rdbuf();
    return buffer.str();
}
//------------------------------------------------------------------------
// Decode base64 that may use the URL-safe alphabet (`-`/`_` in place of
// `+`/`/`). Padding `=` is optional. Returns the raw bytes; on malformed
// input returns an empty vector (which callers treat as a save failure).
std::vector<uint8_t> DecodeBase64UrlSafe(const std::string& in)
{
	static const char table[] =
		"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
	std::vector<uint8_t> out;
	out.reserve((in.size() / 4) * 3);
	uint32_t acc = 0;
	int bits = 0;
	for (char c : in)
	{
		if (c == '=')
			break; // padding ends the payload
		size_t pos = std::find(table, table + 64, c) - table;
		if (pos == 64)
			continue; // whitespace/newline — ignore
		acc = (acc << 6) | static_cast<uint32_t>(pos);
		bits += 6;
		if (bits >= 8)
		{
			bits -= 8;
			out.push_back(static_cast<uint8_t>((acc >> bits) & 0xFF));
		}
	}
	return out;
}
//------------------------------------------------------------------------
// Strip characters that would corrupt a filesystem path or be unsafe on
// the target OS, mirroring the loader's JS-side sanitize.
std::wstring SanitizeAttachmentName(const std::wstring& name)
{
	// Bidi embeddings, overrides and isolates (U+202A-U+202E,
	// U+2066-U+2069) go first: "invoice\x202E" L"fdp.exe" would show as
	// "invoiceexe.pdf" in the page, in Explorer and in Total Commander.
	std::wstring out;
	for (const wchar_t c : name)
		if (!((c >= 0x202A && c <= 0x202E) || (c >= 0x2066 && c <= 0x2069)))
			out += c;
	out.erase(0, out.find_first_not_of(L" ."));
	size_t end = out.find_last_not_of(L" .");
	if (end != std::wstring::npos)
		out.resize(end + 1);
	for (size_t i = 0; i < out.size(); ++i)
	{
		wchar_t c = out[i];
		if (c < 0x20 || c == L'|' || c == L'\"' ||
		    c == L'\\' || c == L'/' || c == L':' || c == L'*' || c == L'?' ||
		    c == L'<' || c == L'>')
			out[i] = L'_';
	}
	if (out.empty())
		return L"attachment";
	// "CON.txt" would be the console device, not a file.
	return IsReservedDeviceName(out) ? L"_" + out : out;
}
//------------------------------------------------------------------------
// Build the JS that reports a save result to the loader's
// `window.__emlSaveResult(status, message)` callback. The message is
// escaped for embedding inside a JS single-quoted string: backslashes,
// single quotes, newlines and tabs become escapes so no quote
// terminates the JS early.
std::wstring BuildSaveResultScript(const std::wstring& status, const std::wstring& message)
{
	std::wstring escaped;
	for (wchar_t c : message)
	{
		switch (c)
		{
		case L'\\': escaped += L"\\\\"; break;
		case L'\'': escaped += L"\\'";  break;
		case L'\n': escaped += L"\\n";  break;
		case L'\r': escaped += L"\\r";  break;
		case L'\t': escaped += L"\\t";  break;
		default:    escaped += c;       break;
		}
	}

	std::wstring script = L"window.__emlSaveResult && window.__emlSaveResult('";
	script += status;
	script += L"','";
	script += escaped;
	script += L"');";
	return script;
}
//------------------------------------------------------------------------
std::string ZoneIdentifierInternet()
{
	return "[ZoneTransfer]\r\nZoneId=3\r\n";
}
//------------------------------------------------------------------------
bool MarkAsFromInternet(const fs::path& path)
{
	fs::path stream = ForFileApi(path);
	stream += L":Zone.Identifier";
	std::ofstream zone(stream, std::ios::binary | std::ios::trunc);
	if (!zone)
		return false;
	zone << ZoneIdentifierInternet();
	return zone.good();
}
//------------------------------------------------------------------------
// Write `bytes` to `<folder>/<filename>`, sanitizing the name first.
std::optional<fs::path> SaveAttachmentToFolder(const std::wstring& folder, const std::wstring& filename,
                                               std::vector<uint8_t>& bytes)
{
	std::wstring safeName = SanitizeAttachmentName(filename);
	if (folder.empty() || safeName.empty())
		return std::nullopt;

	// Never replace an existing file: the name comes from the e-mail.
	const fs::path wanted = fs::path(folder) / safeName;
	fs::path target = wanted;
	for (int n = 2;; ++n)
	{
		std::error_code ec;
		if (!fs::exists(ForFileApi(target), ec) && !ec)
			break;
		if (ec || n > 999)
			return std::nullopt;
		target = wanted.parent_path() /
			(wanted.stem().wstring() + L" (" + std::to_wstring(n) + L")" + wanted.extension().wstring());
	}

	{
		std::ofstream out(ForFileApi(target), std::ios::binary | std::ios::trunc);
		if (!out)
			return std::nullopt;
		out.write(reinterpret_cast<const char*>(bytes.data()),
		          static_cast<std::streamsize>(bytes.size()));
		if (!out.good())
			return std::nullopt;
	}
	// Best effort: a share without alternate streams still gets the file.
	MarkAsFromInternet(target);
	return target;
}
//------------------------------------------------------------------------
