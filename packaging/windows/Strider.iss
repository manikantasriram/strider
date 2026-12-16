#define AppVersion "1.0.0"

[Setup]
AppId=app.strider.wm
AppName=Strider
AppVersion={#AppVersion}
AppPublisher=Manikanta Sriram
AppPublisherURL=https://striderwm.vercel.app/
AppSupportURL=https://striderwm.vercel.app/support/
AppUpdatesURL=https://striderwm.vercel.app/release-notes/
DefaultDirName={localappdata}\Programs\Strider
UninstallDisplayIcon={app}\strider-app.exe
SetupIconFile=..\..\app\src-tauri\icons\icon.ico
OutputDir=..\..\target\installer
OutputBaseFilename=Strider_1.0.0_x64-setup
PrivilegesRequired=lowest
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
MinVersion=10.0.19041
CloseApplications=no
RestartApplications=no
DisableProgramGroupPage=yes
WizardStyle=modern
Compression=lzma2
SolidCompression=yes

[Files]
Source: "..\..\target\release\strider-app.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\Strider"; Filename: "{app}\strider-app.exe"; Parameters: "--settings"

[Registry]
Root: HKCU; Subkey: "Software\Classes\strider"; ValueType: string; ValueData: "URL:Strider"; Flags: uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\Classes\strider"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\strider\shell\open\command"; ValueType: string; ValueData: """{app}\strider-app.exe"" ""%1"""; Flags: uninsdeletekey

[Run]
Filename: "{app}\strider-app.exe"; Parameters: "--settings"; Description: "Open Strider"; Flags: nowait postinstall skipifsilent

[Code]
const
  LegacyUninstall = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\Strider';
  RunKey = 'Software\Microsoft\Windows\CurrentVersion\Run';

// Probe the actual file. No process-name matching, PowerShell or forced shutdown.
function OpenForWrite(Name: String; Access, Share, Security, Disposition, Flags, Template: LongWord): THandle;
  external 'CreateFileW@kernel32.dll stdcall';
function ReleaseFile(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function OpenSetupEvent(Access: LongWord; InheritHandle: Boolean; Name: String): THandle;
  external 'OpenEventW@kernel32.dll stdcall';
function SignalSetupEvent(Handle: THandle): Boolean;
  external 'SetEvent@kernel32.dll stdcall';

function RequestShutdown: Boolean;
var
  Signal: THandle;
begin
  Signal := OpenSetupEvent(2, False, 'Local\app.strider.wm.CloseForSetup');
  Result := Signal <> 0;
  if Result then
  begin
    Result := SignalSetupEvent(Signal);
    ReleaseFile(Signal);
    if Result then Log('Signalled the Strider tray in this session.');
  end;
end;

function Available(const Path: String): Boolean;
var
  Handle: THandle;
begin
  Result := True;
  if not FileExists(Path) then Exit;
  Handle := OpenForWrite(Path, $40000000, 7, 0, 3, 0, 0);
  Result := Handle <> THandle(-1);
  if Result then ReleaseFile(Handle);
end;

function StopInstalledStrider: Boolean;
var
  AppPath: String;
  Code, Attempt: Integer;
  Sent: Boolean;
begin
  AppPath := ExpandConstant('{app}\strider-app.exe');
  Result := Available(AppPath);
  if Result then Exit;
  Log('Strider file in use. Requesting a clean shutdown.');
  Sent := False;
  for Attempt := 1 to 250 do
  begin
    if not Sent then Sent := RequestShutdown;
    // A previous installation may only understand the old command line.
    if (Attempt = 10) and (not Sent) then
      if not Exec(AppPath, '--cmd quit', '', SW_HIDE, ewNoWait, Code) then
        Log('Shutdown request failed: ' + SysErrorMessage(Code));
    Sleep(100);
    Result := Available(AppPath);
    if Result then Exit;
  end;
  Log('Cannot open the installed file for writing: ' + AppPath);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if RegKeyExists(HKCU, LegacyUninstall) or RegKeyExists(HKLM32, LegacyUninstall) or
     RegKeyExists(HKLM64, LegacyUninstall) then
    Result := 'Remove your previous Strider from Installed apps before installing 1.0. Open striderwm.vercel.app/support/#uninstall for the 2.0.9 permissions fix.'
  else if not StopInstalledStrider then
    Result := 'Windows cannot replace strider-app.exe. Check file permissions or close the program holding it, then retry.';
end;

function InitializeUninstall: Boolean;
begin
  Result := StopInstalledStrider;
  if not Result then
    SuppressibleMsgBox('Windows cannot remove strider-app.exe. Check file permissions or close the program holding it, then retry.',
      mbError, MB_OK, IDOK);
end;

procedure RemoveStriderStartup(const Name: String);
var
  Value, AppPath: String;
begin
  AppPath := ExpandConstant('{app}\strider-app.exe');
  if RegQueryStringValue(HKCU, RunKey, Name, Value) then
    if (CompareText(Value, AppPath) = 0) or (CompareText(Value, '"' + AppPath + '"') = 0) then
      RegDeleteValue(HKCU, RunKey, Name);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    RemoveStriderStartup('Strider');
    RemoveStriderStartup('strider-app');
  end;
end;
