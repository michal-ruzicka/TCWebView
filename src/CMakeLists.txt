cmake_minimum_required(VERSION 3.20)

# Header dependencies come from CMake's own scanner, not from cl's
# /showIncludes. CMake filters those lines out of cl's output by a prefix
# it detects once, when configuring, from a cl run without this project's
# options, read in the console's code page. cl prints the prefix in its own
# language, and with /utf-8 in UTF-8: with a localised cl (Czech, say) the
# two spellings differ, nothing is filtered and every included header ends
# up in the log; whether they match depends on the window's code page.
# VSLANG=1033 does not help where Visual Studio has no English language
# pack. The scanner misses only computed includes (#include MACRO), which
# this code does not use. Must be set before project().
set(CMAKE_DEPENDS_USE_COMPILER FALSE)

project(TCWebView LANGUAGES CXX RC)

# The plugin and its tests: Windows only (Total Commander). build.cmd builds
# both bitnesses with MSVC and the NMake generator, each into a build folder
# of its own that it keeps between runs, so a rebuild compiles only what
# changed. Everything the build uses is in the repository (third_party/);
# nothing is downloaded.
if(NOT WIN32)
    message(FATAL_ERROR "TCWebView is a Total Commander plugin: build it for Windows (build.cmd).")
endif()

set(THIRD_PARTY "${CMAKE_CURRENT_SOURCE_DIR}/third_party")

if(MSVC)
    # The newest language level, as the code uses C++23 library parts.
    add_compile_options(/std:c++latest)
    # Source files are UTF-8 (no BOM). Without /utf-8 MSVC reads non-ASCII
    # bytes in them in the system's ANSI code page.
    add_compile_options(/utf-8 /W3 /permissive- /EHsc)

    # Reproducible builds: no timestamps or other per-build noise in object
    # files, a zero PE TimeDateStamp, and source paths as ./ wherever the
    # checkout lives.
    add_compile_options(/Brepro /experimental:deterministic)
    add_link_options(/BREPRO)
    file(TO_NATIVE_PATH "${CMAKE_SOURCE_DIR}/" _src_native)
    add_compile_options("/pathmap:${_src_native}=./")

    # Static C/C++ runtime: no vcruntime*.dll next to the plugin.
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded")
else()
    # llvm-mingw, for a compile and test check on another system only.
    set(CMAKE_CXX_STANDARD 23)
    set(CMAKE_CXX_STANDARD_REQUIRED ON)
endif()
add_compile_definitions(UNICODE _UNICODE)

# ---------------------------------------------------------------------------
# Version: version= in pluginst.inf is the single source of truth; it
# becomes version.h (for the VERSIONINFO resource) at configure time.
# ---------------------------------------------------------------------------
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS pluginst.inf)
file(STRINGS pluginst.inf _version_line REGEX "^version=")
if(NOT _version_line MATCHES "^version=(([0-9]+)\\.([0-9]+)\\.([0-9]+)(-[0-9A-Za-z.]+)?)[\r]*$")
    message(FATAL_ERROR "pluginst.inf: no version=MAJOR.MINOR.PATCH[-suffix] line")
endif()
set(TCWV_VERSION "${CMAKE_MATCH_1}")
set(TCWV_VER_MAJOR ${CMAKE_MATCH_2})
set(TCWV_VER_MINOR ${CMAKE_MATCH_3})
set(TCWV_VER_PATCH ${CMAKE_MATCH_4})

if(CMAKE_SIZEOF_VOID_P EQUAL 8)
    set(TCWV_SUFFIX ".wlx64")
    set(_arch x64)
else()
    set(TCWV_SUFFIX ".wlx")
    set(_arch x86)
endif()

# ---------------------------------------------------------------------------
# Core: everything but the WebView2 host and the plugin's exports, compiled
# once for the plugin and the tests. An OBJECT library, not a static one:
# each processor registers itself through a static object in its own .cpp
# that nothing else refers to, and a linker drops such members of a .lib.
# ---------------------------------------------------------------------------
add_library(webviewcore OBJECT
    plugin/CharsetOverride.cpp
    plugin/Globals.cpp
    plugin/Navigator.cpp
    plugin/Platform.cpp
    plugin/ShortcutCard.cpp
    plugin/WebPolicy.cpp
    plugin/WlxDetect.cpp
    plugin/ZoomHotkey.cpp
    plugin/Processors/AdocProcessor.cpp
    plugin/Processors/BaseFileProcessor.cpp
    plugin/Processors/CsvProcessor.cpp
    plugin/Processors/DataProcessor.cpp
    plugin/Processors/DirProcessor.cpp
    plugin/Processors/DirThumbnails.cpp
    plugin/Processors/EmProcessor.cpp
    plugin/Processors/HtmlProcessor.cpp
    plugin/Processors/ImgProcessor.cpp
    plugin/Processors/MdProcessor.cpp
    plugin/Processors/MhtProcessor.cpp
    plugin/Processors/NotebookProcessor.cpp
    plugin/Processors/OtherProcessor.cpp
    plugin/Processors/PlainProcessor.cpp
    plugin/Processors/ProcessorInterface.cpp
    plugin/Processors/ProcessorRegistry.cpp
    plugin/Processors/RstProcessor.cpp
    plugin/Processors/UrlProcessor.cpp
)
target_include_directories(webviewcore PUBLIC
    plugin
    "${THIRD_PARTY}/wil/include"
    "${THIRD_PARTY}/webview2/include"
    "${THIRD_PARTY}/mini/include")
target_link_libraries(webviewcore PUBLIC shlwapi mpr gdiplus propsys crypt32)

# ---------------------------------------------------------------------------
# The Lister plugin, TCWebView.wlx (32-bit) / .wlx64 (64-bit).
# ---------------------------------------------------------------------------
# WebView2's static loader is an MSVC library: other toolchains (llvm-mingw,
# to compile and run the tests elsewhere) build the tests only.
if(MSVC)
    add_library(TCWebView SHARED
        plugin/DllMain.cpp
        plugin/WebLister.cpp
        plugin/UrlLauncher.cpp
        plugin/WebView/WebView2Backend.cpp
        plugin/WebView/WebViewFactory.cpp
        plugin/TCWebView.def
        plugin/TCWebView.rc   # VERSIONINFO
    )
    set_target_properties(TCWebView PROPERTIES SUFFIX "${TCWV_SUFFIX}" PREFIX "")
    set(TCWV_FILE_NAME "TCWebView${TCWV_SUFFIX}")
    configure_file(plugin/version.h.in version.h @ONLY)
    target_include_directories(TCWebView PRIVATE ${CMAKE_CURRENT_BINARY_DIR})
    target_compile_definitions(TCWebView PRIVATE _WINDOWS _USRDLL)
    target_link_libraries(TCWebView PRIVATE webviewcore "${THIRD_PARTY}/webview2/${_arch}/WebView2LoaderStatic.lib")
endif()

# ---------------------------------------------------------------------------
# Tests: Catch2 over the core, with a mock web view.
# ---------------------------------------------------------------------------
enable_testing()
add_executable(webviewtests
    tests/charset_override.cpp
    tests/tier1_helpers.cpp
    tests/tier2_config.cpp
    tests/tier3_paths.cpp
    tests/tier4_extractions.cpp
    tests/tier5_processors.cpp
    tests/tier6_offline.cpp
    "${THIRD_PARTY}/catch2/catch_amalgamated.cpp"
)
target_include_directories(webviewtests PRIVATE tests "${THIRD_PARTY}/catch2")
target_precompile_headers(webviewtests PRIVATE tests/pch.h)
set_source_files_properties("${THIRD_PARTY}/catch2/catch_amalgamated.cpp" PROPERTIES SKIP_PRECOMPILE_HEADERS ON)
target_link_libraries(webviewtests PRIVATE webviewcore wininet)
if(MINGW)
    # Catch2's main() is wmain() under UNICODE; MSVC finds it by itself.
    target_link_options(webviewtests PRIVATE -municode)
endif()
add_test(NAME webviewtests COMMAND webviewtests)
