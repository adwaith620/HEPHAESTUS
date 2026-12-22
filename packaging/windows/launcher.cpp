// TALOS Windows launcher. Build x64 with the static CRT, see build.ps1.
// Only fixed, trusted CLI paths and switches can be launched. Never log the private Studio URL.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <string>

static int error(const wchar_t* message) {
    MessageBoxW(nullptr, message, L"@NAME@", MB_ICONERROR | MB_OK);
    return 1;
}

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
    int count = 0;
    auto args = CommandLineToArgvW(GetCommandLineW(), &count);
    if (!args) return 2;
    std::wstring mode = count == 2 ? args[1] : L"";
    LocalFree(args);
    if (count > 2 || (count == 2 && mode != L"--stop" && mode != L"--start")) return 2;
    wchar_t path[32768];
    auto len = GetModuleFileNameW(nullptr, path, ARRAYSIZE(path));
    if (!len || len >= ARRAYSIZE(path)) return 1;
    std::wstring base(path, len);
    base.resize(base.rfind(L'\\'));
    const auto runtime = base + L"\\runtime\\node.exe";
    const auto cli = base + L"\\app\\src\\cli.ts";
    if (GetFileAttributesW(runtime.c_str()) == INVALID_FILE_ATTRIBUTES ||
        GetFileAttributesW(cli.c_str()) == INVALID_FILE_ATTRIBUTES)
        return error(L"Installation files are missing. Please reinstall @NAME@.");

    len = GetEnvironmentVariableW(L"LOCALAPPDATA", path, ARRAYSIZE(path));
    if (!len || len >= ARRAYSIZE(path) || len < 3 || path[1] != L':' || path[2] != L'\\')
        return error(L"The Windows local application data folder is unavailable.");
    const auto profile = std::wstring(path, len) + L"\\TALOS\\@PROFILE@";
    const auto work = profile + L"\\Workspace";
    const auto home = profile + L"\\State";
    int result = SHCreateDirectoryExW(nullptr, work.c_str(), nullptr);
    if (result != ERROR_SUCCESS && result != ERROR_ALREADY_EXISTS)
        return error(L"Could not create the private TALOS workspace.");
    if (!SetEnvironmentVariableW(L"TALOS_HOME", home.c_str()) ||
        !SetEnvironmentVariableW(L"TALOS_VAULT", L"") ||
        !SetEnvironmentVariableW(L"TALOS_READERS", L""))
        return error(L"Could not select the private profile.");
    SetEnvironmentVariableW(L"NODE_OPTIONS", nullptr);
    SetEnvironmentVariableW(L"NODE_PATH", nullptr);
    std::wstring cmd = L"\"" + runtime + L"\" \"" + cli + L"\" ";
    if (mode == L"--stop") cmd += L"stop";
    else if (mode == L"--start") cmd += L"start --background";
    else cmd += L"start --background --open";
    STARTUPINFOW si = {};
    si.cb = sizeof(si);
    PROCESS_INFORMATION pi = {};
    if (!CreateProcessW(runtime.c_str(), cmd.data(), nullptr, nullptr, FALSE,
          CREATE_NO_WINDOW, nullptr, work.c_str(), &si, &pi))
        return error(L"Cannot start the bundled runtime. Please reinstall @NAME@.");
    CloseHandle(pi.hThread);
    DWORD status = 1;
    if (WaitForSingleObject(pi.hProcess, 60000) == WAIT_OBJECT_0)
        GetExitCodeProcess(pi.hProcess, &status);
    CloseHandle(pi.hProcess);
    if (status && mode != L"--start")
        return error(L"TALOS Studio could not complete the request. Check that your data folder is writable and try again.");
    return status ? 1 : 0;
}
