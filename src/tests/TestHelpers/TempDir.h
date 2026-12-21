#pragma once

#include <filesystem>
#include <random>
#include <stdexcept>
#include <string>

// A new, empty folder below %TEMP% for one test, removed with all its
// contents afterwards. The name is random and the folder must not exist
// yet: a fixed name (EVTEST_1, ...) met the leftovers of an earlier run
// that stopped half-way, and a test that expects to create a folder in it
// then failed. Removal goes through \\?\ on Windows, so trees below paths
// longer than MAX_PATH (the long-path tests) are removed too.
class TempDir {
public:
    TempDir() {
        // In its final form, the one the plugin's GetPhysicalPath gives
        // (GetFinalPathNameByHandleW): %TEMP% may hold 8.3 names
        // (C:\Users\RUNNER~1 on GitHub's runners), and tests compare paths.
        std::error_code canonicalError;
        auto base = std::filesystem::canonical(std::filesystem::temp_directory_path(), canonicalError);
        if (canonicalError)
            base = std::filesystem::temp_directory_path();
        std::random_device rd;
        for (int attempt = 0; attempt < 16; ++attempt)
        {
            mPath = base / ("EVTEST_" + std::to_string(rd()) + std::to_string(rd()));
            std::error_code ec;
            if (std::filesystem::create_directory(mPath, ec))
                return;
        }
        throw std::runtime_error("TempDir: cannot create a new folder below the temp folder");
    }
    ~TempDir() {
        std::error_code ec;
        std::filesystem::remove_all(longPath(mPath), ec);
    }
    TempDir(const TempDir&) = delete;
    TempDir& operator=(const TempDir&) = delete;
    const std::filesystem::path& path() const { return mPath; }
private:
    static std::filesystem::path longPath(const std::filesystem::path& p) {
        const std::wstring s = p.wstring();
        if (s.rfind(L"\\\\", 0) == 0)
            return s.rfind(L"\\\\?\\", 0) == 0 ? p : std::filesystem::path(L"\\\\?\\UNC\\" + s.substr(2));
        return std::filesystem::path(L"\\\\?\\" + s);
    }
    std::filesystem::path mPath;
};
