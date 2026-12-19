#pragma once

#include <mini/ini.h>
#include <filesystem>
#include <string>

// Build the Total Commander detect string from the [Extensions] section.
// Pure: no global state, no COM, no I/O — takes the ini structure as input.
// For Total Commander's MULTIMEDIA form (CopyMultimediaDetectString), an
// [Extensions] Images type is listed only if [Images] InsteadOfTC names it
// (ImagesInsteadOfTC): Total Commander then shows every other image in its
// own viewer, and TCWebView opens them only when chosen by hand (isType
// still accepts them).
std::string BuildDetectString(const mINI::INIStructure& ini);

// [Images] InsteadOfTC: the image types Total Commander offers to
// TCWebView before its own image viewer. "ICO,SVG,WEBP" when the key is
// missing; "*" for every [Extensions] Images type; empty for none.
std::string ImagesInsteadOfTC(const mINI::INIStructure& ini);

// The comma-separated extensions of one [Extensions] type. A type added
// after TCWebView.ini files were already in use (Data, CSV, Notebook) has a built-in
// default for an ini that lacks its key, so an update enables it without
// an edit; an empty value ("Data=") still turns it off.
std::string ExtensionList(const mINI::INIStructure& ini, const std::string& type);

// Whether `ext` (with or without its dot, any case) is one of the
// comma-separated extensions in `list`, compared as BuildDetectString
// reads them: each trimmed of spaces and tabs, case ignored. The plugin
// must accept every file its detect string lets Total Commander send.
bool ExtensionInList(const std::string& list, std::string ext);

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

// Total Commander's form of the detect string: `MULTIMEDIA & (<tokens>)`.
// MULTIMEDIA is always true; its presence makes Total Commander give the
// plugin the files its own image/multimedia viewer would take (images,
// ICO among them) instead of using that viewer first. Whole tokens as in
// CopyDetectStringBounded, within the brackets; no extensions give an
// empty string (MULTIMEDIA alone would claim every multimedia file).
// Returns false if some tokens were omitted.
bool CopyMultimediaDetectString(const std::string& tokens, char* dest, int maxlen);