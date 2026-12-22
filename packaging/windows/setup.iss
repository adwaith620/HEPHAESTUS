[Setup]
AppId={{@GUID@}
AppName=@NAME@
AppVersion=@VERSION@
AppVerName=TALOS Studio @VERSION@
AppPublisher=adwaith620
AppPublisherURL=https://github.com/adwaith620/TALOS
AppSupportURL=https://github.com/adwaith620/TALOS/issues
AppUpdatesURL=https://github.com/adwaith620/TALOS/releases
VersionInfoVersion=@NUMERIC@
VersionInfoDescription=@NAME@ Setup
VersionInfoProductName=TALOS Studio
VersionInfoProductTextVersion=@VERSION@
VersionInfoCompany=adwaith620
DefaultDirName={localappdata}\Programs\@NAME@
DefaultGroupName=@NAME@
PrivilegesRequired=lowest
MinVersion=10.0.19045
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=no
WizardStyle=modern
SetupIconFile=TALOS.ico
UninstallDisplayIcon={app}\TALOS.exe
UninstallDisplayName=@NAME@
OutputDir=output
OutputBaseFilename=TALOS-@VERSION@-windows-x64-setup
Compression=lzma2/normal
SolidCompression=yes
SetupLogging=no
CloseApplications=yes
CloseApplicationsFilter=TALOS.exe,node.exe
RestartApplications=no
ChangesEnvironment=no
UsePreviousTasks=no
[Messages]
WelcomeLabel1=Welcome to TALOS Studio
WelcomeLabel2=Install TALOS Studio @VERSION@ for your Windows account. The installer includes a private Node.js runtime and works offline.%n%nStudio opens in your default browser. Your workspace and data stay separate from the program files.%n%nIf you already have Studio open, stop it in Settings before continuing.
FinishedHeadingLabel=TALOS Studio is ready
FinishedLabel=Open @NAME@ from the Start menu. Choose Offline mock to try chat without a provider account.%n%nClosing the browser tab keeps Studio running. Use Settings > Shut down or Stop @NAME@ in the Start menu to exit.
[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; Flags: unchecked
[Files]
Source: "TALOS.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "node.exe"; DestDir: "{app}\runtime"; Flags: ignoreversion
Source: "NODE-LICENSE.txt"; DestDir: "{app}\runtime"; Flags: ignoreversion
Source: "Getting started.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "app\src\*"; DestDir: "{app}\app\src"; Flags: ignoreversion recursesubdirs
Source: "app\node_modules\*"; Excludes: "\.bin\*"; DestDir: "{app}\app\node_modules"; Flags: ignoreversion recursesubdirs
Source: "app\examples\*"; DestDir: "{app}\app\examples"; Flags: ignoreversion recursesubdirs
Source: "app\package*.json"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "app\LICENSE"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "app\THIRD_PARTY_NOTICES.md"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "app\SECURITY.md"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "app\packaging\windows\*"; DestDir: "{app}\packaging"; Flags: ignoreversion
[Icons]
Name: "{group}\@NAME@"; Filename: "{app}\TALOS.exe"; WorkingDir: "{app}"
Name: "{group}\Stop @NAME@"; Filename: "{app}\TALOS.exe"; Parameters: "--stop"; WorkingDir: "{app}"
Name: "{group}\Getting started"; Filename: "{app}\Getting started.txt"; WorkingDir: "{app}"
Name: "{userdesktop}\@NAME@"; Filename: "{app}\TALOS.exe"; WorkingDir: "{app}"; Tasks: desktopicon
[Run]
Filename: "{app}\TALOS.exe"; Description: "Open @NAME@"; Flags: nowait postinstall skipifsilent
