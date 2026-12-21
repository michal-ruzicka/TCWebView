#pragma once

#include <filesystem>
#include <string>

//------------------------------------------------------------------------
// File system, environment and temporary file helpers (Platform.cpp).
namespace fs = std::filesystem;

std::wstring GetModulePath();
std::wstring ExpandEnv(const std::wstring& path);
std::wstring GetPhysicalPathForLink(const fs::path& path);
std::wstring GetPhysicalPath(const fs::path& path);
// True when the (already-normalized) path lives on a network share rather
// than a local volume. On Windows this distinguishes UNC paths
// (\\server\share\...) which the WebView2 virtual-host mapping cannot serve
// (the renderer has no credentials for the share), so processors then route
// content through the host-side evh:// scheme.
bool IsNetworkPath(const fs::path& path);
// The form of `path` to hand to a file system API. Total Commander passes
// paths beyond MAX_PATH without the \\?\ prefix, and neither Win32 nor
// MSVC's std::filesystem adds it for a process that is not long-path
// aware, so every open/stat/list of a viewed file or folder goes through
// this: the full path, prefixed with \\?\ (or \\?\UNC\) when it
// is long. Use it only for the call; keep the
// plain form for URLs and display.
fs::path ForFileApi(const fs::path& path);
// True when the document must be served by the plugin itself (the
// host-side evh:// scheme) rather than through the engine's virtual-host
// folder mapping: network shares and paths too long for it.
bool NeedsHostSideServing(const fs::path& path);
// Pure string part of ForFileApi, portable for tests: `absolute` (a full
// path with backslashes) as an extended-length path when it reaches
// `limit` characters; \\?\ and \\.\ paths and relative ones unchanged.
std::wstring ExtendedLengthForm(const std::wstring& absolute, size_t limit);
std::wstring GenTempFile(const fs::path& path, const std::wstring& ext);
// A new, empty folder with a random name inside this process's own folder
// below %TEMP% (TCWebView-<random>), which RemoveTempFiles deletes with
// everything in it. One per temporary file: a folder given to the web
// engine (a virtual host mapping) then holds that file only, never other
// documents or other programs' files. Empty path on failure.
fs::path NewTempFolder();
void RemoveTempFiles();
std::wstring PickFolder(const void* parentWindow, const std::wstring& defaultFolder = L"");	// empty string = user cancelled
// "Save as" dialog: the full path the user chose (an existing file only
// after confirming to replace it), or empty when cancelled.
std::wstring PickSaveFile(const void* parentWindow, const std::wstring& defaultFolder, const std::wstring& defaultName);
//------------------------------------------------------------------------
