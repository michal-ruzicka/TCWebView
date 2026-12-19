#include "WlxDetect.h"
#include <cstring>
#include <algorithm>
#include <cctype>
#include <set>
#include <sstream>
#include <vector>
#include <cstdlib>

//------------------------------------------------------------------------
std::string ImagesInsteadOfTC(const mINI::INIStructure& ini)
{
	const auto& img = ini.get("Images");
	if (!img.has("InsteadOfTC"))
		return "ICO,SVG,WEBP";
	const auto value = img.get("InsteadOfTC");
	const auto first = value.find_first_not_of(" \t");
	if (first != std::string::npos && value[first] == '*')
		return ExtensionList(ini, "Images");
	return value;
}
//------------------------------------------------------------------------
std::string BuildDetectString(const mINI::INIStructure& ini)
{
	const std::string offeredImages = ImagesInsteadOfTC(ini);
	// The extensions of every type as EXT="A"|EXT="B"|..., in upper case,
	// sorted and each once (an extension may be listed under two types),
	// so a user can find one in Total Commander's plugin settings.

	// NOTE(mm): all type sections should be listed here!
	static const std::vector<std::string> secs = { "HTML", "Markdown", "AsciiDoc", "URL", "MHTML", "EML", "RST", "Images", "Other", "Data", "CSV", "Notebook" };

	std::set<std::string> exts;
	for (const auto& sec : secs)
	{
		std::istringstream list(ExtensionList(ini, sec));
		for (std::string ext; std::getline(list, ext, ',');)
		{
			const auto first = ext.find_first_not_of(" \t");
			const auto last = ext.find_last_not_of(" \t");
			// An empty token would match directories, whatever Dirs says.
			if (first == std::string::npos)
				continue;
			ext = ext.substr(first, last - first + 1);
			if (sec == "Images" && !ExtensionInList(offeredImages, ext))
				continue;
			std::transform(ext.begin(), ext.end(), ext.begin(),
				[](unsigned char c) { return static_cast<char>(std::toupper(c)); });
			exts.insert(ext);
		}
	}

	std::string out;
	for (const auto& ext : exts)
		out += (out.empty() ? "" : "|") + ("EXT=\"" + ext + "\"");

	// Directories match the empty extension.
	if (std::atoi(ini.get("Extensions").get("Dirs").c_str()))
		out += (out.empty() ? "" : "|") + std::string("EXT=\"\"");
	return out;
}
//------------------------------------------------------------------------
std::string ExtensionList(const mINI::INIStructure& ini, const std::string& type)
{
	const auto& extIni = ini.get("Extensions");
	if (!extIni.has(type) && type == "Data")
		return "JSON,XML,YAML,YML,XSL,XSLT,XSD,DIFF,PATCH,JSONL,NDJSON,TOML,INI,PROPERTIES,ENV";
	if (!extIni.has(type) && type == "CSV")
		return "CSV,TSV";
	if (!extIni.has(type) && type == "Notebook")
		return "IPYNB";
	return extIni.get(type);
}
//------------------------------------------------------------------------
bool CopyMultimediaDetectString(const std::string& tokens, char* dest, int maxlen)
{
	static const std::string prefix = "MULTIMEDIA & (", suffix = ")";
	if (!dest || maxlen <= 0)
		return false;
	dest[0] = '\0';
	if (tokens.empty())
		return true;
	const int room = maxlen - static_cast<int>(prefix.size() + suffix.size());
	if (room <= 1)
		return false;
	std::string inner(static_cast<size_t>(room), '\0');
	const bool whole = CopyDetectStringBounded(tokens, inner.data(), room);
	inner.resize(std::strlen(inner.c_str()));
	if (inner.empty())
		return false;
	const std::string out = prefix + inner + suffix;
	std::memcpy(dest, out.c_str(), out.size() + 1);
	return whole;
}
//------------------------------------------------------------------------
bool ExtensionInList(const std::string& list, std::string ext)
{
	auto upper = [](std::string& s)
	{
		std::transform(s.begin(), s.end(), s.begin(),
			[](unsigned char c) { return static_cast<char>(std::toupper(c)); });
	};
	if (!ext.empty() && ext.front() == '.')
		ext.erase(0, 1);
	upper(ext);
	std::istringstream is(list);
	for (std::string token; std::getline(is, token, ',');)
	{
		const auto first = token.find_first_not_of(" \t");
		if (first == std::string::npos)
			continue;
		const auto last = token.find_last_not_of(" \t");
		token = token.substr(first, last - first + 1);
		upper(token);
		if (token == ext)
			return true;
	}
	return false;
}
//------------------------------------------------------------------------
bool CopyDetectStringBounded(const std::string& str, char* dest, int maxlen)
{
	// Token format is fixed by BuildDetectString: `EXT="..."` tokens joined
	// by '|' with no '|' inside a token (extension lists are comma-separated
	// and never contain '|'). So cutting after the last '|' within the
	// buffer keeps only whole extensions. If that assumption ever changes,
	// this boundary scan must be revisited.
	if (!dest || maxlen <= 0)
		return false;

	const size_t limit = static_cast<size_t>(maxlen) - 1;	// room for the NUL

	if (str.size() <= limit)
	{
		std::memcpy(dest, str.c_str(), str.size());
		dest[str.size()] = '\0';
		return true;
	}

	if (limit == 0)
	{
		dest[0] = '\0';
		return false;
	}

	// Largest '|' boundary strictly before the limit (ending exactly at the
	// boundary would leave no room for the NUL).
	const size_t cut = str.find_last_of('|', limit - 1);
	if (cut == std::string::npos)
	{
		// Even one token doesn't fit; emit an empty (harmless) string.
		dest[0] = '\0';
		return false;
	}

	size_t len = cut + 1;
	if (str[len - 1] == '|')
		--len;	// drop the trailing boundary separator
	std::memcpy(dest, str.c_str(), len);
	dest[len] = '\0';
	return false;
}
//------------------------------------------------------------------------
std::filesystem::path ListerExtension(const std::filesystem::path& path)
{
	const auto name = path.filename().wstring();
	if (path.extension().empty() && name.size() > 1 && name[0] == L'.' && name.find(L'.', 1) == std::wstring::npos)
		return name;
	return path.extension();
}
//------------------------------------------------------------------------
