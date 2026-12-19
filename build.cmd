@echo off
REM ===========================================================================
REM Builds the TCWebView Lister plugin for Total Commander.
REM
REM   build.cmd
REM
REM Uses the Visual Studio installed on this computer and the libraries
REM committed under src\third_party\: it downloads and installs nothing, and
REM needs neither vcpkg nor Python. Runs the loaders' JavaScript tests in
REM headless Edge, builds both bitnesses, runs the C++ tests,
REM and packs the release ZIP into dist\, which holds nothing else.
REM
REM Each bitness is built by CMake with the NMake generator into a folder
REM of its own, kept between runs: a second build compiles only what
REM changed (delete build\ for a clean one).
REM
REM   build\x86\TCWebView.wlx, build\x64\TCWebView.wlx64
REM   build\buildinfo.txt       (commit and toolchain of this build)
REM   build\fingerprint-x86.txt, build\fingerprint-x64.txt
REM                             (toolchain, libraries, options and hashes of
REM                              every object, to compare with another build
REM                              when the ZIP hashes differ)
REM   dist\TCWebView.v<version>.zip   (TC auto-install; version from
REM                                   src\pluginst.inf)
REM
REM Prerequisites: Visual Studio 2026 (any edition, or its Build Tools) with
REM the components in .vsconfig - the MSVC 14.51 toolset, Windows SDK
REM 10.0.26100.0 and CMake - and Git. With several Visual Studio installations, set
REM TCWV_VSINSTALL to the folder of the one to use (CI sets C:\BuildTools);
REM otherwise vswhere picks the newest.
REM
REM Uncommitted changes are built and packed, with a warning (and a line in
REM buildinfo.txt). In CI (CI is set) they fail the build.
REM ===========================================================================

REM Nothing set here outlives the run, in this window or the next build.
setlocal enabledelayedexpansion

REM Pinned toolchain, the same as the other Total Commander plugins
REM (TCCalCardView). Another one still builds, with a warning: its binaries
REM differ from the release's. Update with .vsconfig and .github\workflows\build.yml.
set EXPECTED_VS=18.13.1
set EXPECTED_CL=19.51.36263
set MSVC_TOOLSET=14.51
set WINDOWS_SDK=10.0.26100.0

set ROOT=%~dp0
if "%ROOT:~-1%"=="\" set ROOT=%ROOT:~0,-1%
cd /d "%ROOT%"

REM The build depends on this script and the repository only, not on what
REM the window holds from earlier: variables that cl, link, rc, NMake or
REM CMake read by themselves are cleared (a Developer Command Prompt, an
REM IDE terminal or a user's own setup may set them, and each changes the
REM binaries or the log). VsDevCmd sets INCLUDE, LIB and LIBPATH again for
REM each bitness.
for %%v in (CL _CL_ LINK _LINK_ INCLUDE LIB LIBPATH EXTERNAL_INCLUDE) do set %%v=
for %%v in (VS_UNICODE_OUTPUT MAKEFLAGS CC CXX RC CFLAGS CXXFLAGS LDFLAGS RCFLAGS) do set %%v=
for %%v in (CMAKE_GENERATOR CMAKE_GENERATOR_INSTANCE CMAKE_GENERATOR_PLATFORM CMAKE_GENERATOR_TOOLSET) do set %%v=
for %%v in (CMAKE_BUILD_TYPE CMAKE_CONFIGURATION_TYPES CMAKE_TOOLCHAIN_FILE CMAKE_EXPORT_COMPILE_COMMANDS) do set %%v=
for %%v in (CMAKE_PREFIX_PATH CMAKE_INCLUDE_PATH CMAKE_LIBRARY_PATH CMAKE_PROGRAM_PATH) do set %%v=
for %%v in (CMAKE_C_COMPILER_LAUNCHER CMAKE_CXX_COMPILER_LAUNCHER CMAKE_CXX_LINKER_LAUNCHER) do set %%v=
for %%v in (CMAKE_BUILD_PARALLEL_LEVEL CTEST_PARALLEL_LEVEL CTEST_OUTPUT_ON_FAILURE) do set %%v=

REM A window that already ran VsDevCmd (a Developer Command Prompt) has
REM its tools on PATH ahead of anything this build sets up, for one
REM bitness and maybe another Visual Studio: refused rather than mixed.
if defined VSCMD_VER (
    echo ERROR: this window already has a Visual Studio environment ^(VSCMD_VER=%VSCMD_VER%^).
    echo        Run build.cmd from a new, plain Command Prompt.
    goto :error
)

if not exist build mkdir build

set ALLOW_DIRTY=-AllowDirty
if defined CI set ALLOW_DIRTY=

echo === Check sources ===
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File src\tools\check-sources.ps1
if errorlevel 1 goto :error

echo.
echo === Loader tests (JavaScript, headless Edge) ===
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File src\tools\run-js-tests.ps1
if errorlevel 1 goto :error

set VSINSTALL=%TCWV_VSINSTALL%
if not defined VSINSTALL for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -products * -latest -property installationPath`) do set VSINSTALL=%%i
if not defined VSINSTALL (
    echo ERROR: Visual Studio was not found. Install Visual Studio 2026 with the components in .vsconfig.
    goto :error
)
set VSDEVCMD=%VSINSTALL%\Common7\Tools\VsDevCmd.bat

for /f "usebackq tokens=*" %%c in (`git rev-parse HEAD`) do set COMMIT=%%c
for /f "usebackq tokens=*" %%d in (`git status --porcelain --untracked-files=no`) do set DIRTY=1
> build\buildinfo.txt echo source %COMMIT%
if defined DIRTY >> build\buildinfo.txt echo source has uncommitted changes

call :build x86
if errorlevel 1 goto :error
call :build x64
if errorlevel 1 goto :error

echo.
echo === Package ===
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File src\tools\package-release.ps1 -Out dist -BuildInfo build\buildinfo.txt %ALLOW_DIRTY%
if errorlevel 1 goto :error

findstr /c:"WARNING" build\buildinfo.txt >nul && (
    echo.
    echo WARNING: built with another toolchain than the release ^(see above^); the binaries differ from the release's.
)
echo.
echo Done.
exit /b 0

REM ---------------------------------------------------------------------------
REM :build <arch: x86 or x64>
REM Each bitness in its own environment, so the two do not mix.
:build
setlocal
echo.
echo === Build %1 ===
call "%VSDEVCMD%" -no_logo -startdir=none -arch=%1 -host_arch=x64 -vcvars_ver=%MSVC_TOOLSET%
if errorlevel 1 (
    echo ERROR: VsDevCmd failed. Is the MSVC %MSVC_TOOLSET% toolset installed ^(.vsconfig^)?
    exit /b 1
)
REM A Visual Studio update can service the toolset libraries and the SDK
REM without changing the cl.exe version, so all three are checked.
set ACTUAL_CL=unknown
for /f "tokens=7 delims= " %%v in ('cl.exe 2^>^&1 ^| findstr /C:"Compiler Version"') do set ACTUAL_CL=%%v
set ACTUAL_SDK=%WindowsSDKVersion:\=%
>> build\buildinfo.txt echo %1 visual-studio %VSCMD_VER% msvc %VCToolsVersion% cl %ACTUAL_CL% sdk %ACTUAL_SDK%
if not "%VSCMD_VER%"=="%EXPECTED_VS%" call :warn "Visual Studio %VSCMD_VER%, the release uses %EXPECTED_VS%"
if not "%ACTUAL_CL%"=="%EXPECTED_CL%" call :warn "cl.exe %ACTUAL_CL%, the release uses %EXPECTED_CL%"
REM The Visual Studio generators find no instance in Build Tools installed
REM without the IDE; NMake runs in the environment VsDevCmd set up above.
cmake -S src -B build\%1 -G "NMake Makefiles" -DCMAKE_BUILD_TYPE=Release -DCMAKE_SYSTEM_VERSION=%WINDOWS_SDK%
if errorlevel 1 exit /b 1
cmake --build build\%1
if errorlevel 1 exit /b 1
echo.
echo === Tests %1 ===
ctest --test-dir build\%1 --output-on-failure
if errorlevel 1 exit /b 1
echo.
echo === Fingerprint %1 ===
REM A diagnostic, not part of the release: a failure only warns.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File build-fingerprint.ps1 -BuildDir build\%1 -SourceDir src -OutFile build\fingerprint-%1.txt
if errorlevel 1 echo WARNING: could not write build\fingerprint-%1.txt
endlocal
exit /b 0

:warn
echo WARNING: %~1; the binaries will differ from the release's.
>> build\buildinfo.txt echo WARNING: %~1
exit /b 0

:error
echo.
echo BUILD FAILED
exit /b 1
