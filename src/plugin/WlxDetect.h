#pragma once

#include <mini/ini.h>
#include <filesystem>
#include <string>

// Build the Total Commander detect string from the [Extensions] section.
// Pure: no global state, no COM, no I/O — takes the ini structure as input.
std::string BuildDetectString(const mINI::INIStructure& ini);

// The comma-separated extensions of one [Extensions] type. A type added
// after edgeviewer.ini files were already in use (Data, CSV) has a built-in
// default for an ini that lacks its key, so an update enables it without
// an edit; an empty value ("Data=") still turns it off.
std::string ExtensionList(const mINI::INIStructure& ini, const std::string& type);

// The extension Total Commander gives a file: like path::extension(), but
// a name that only starts with a dot (".env", ".gitignore") has the rest
// of the name as its extension, where path::extension() gives none.
std::filesystem::path ListerExtension(const std::filesystem::path& path);

// Fill `dest` (buffer of `maxlen` chars, NUL-terminated) with as many whole
// extension tokens from `str` as fit, stopping at a token boundary so no
// extension is partially written. Returns true if the entire string was
// copied; false if some tokens were omitted (dest then holds the maximal
// whole-token prefix).
// Pure: no global state, no COM, no I/O.
bool CopyDetectStringBounded(const std::string& str, char* dest, int maxlen);