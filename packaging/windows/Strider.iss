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

function StopInstalledStrider: Boolean;
var
  AppPath, Command: String;
  ExitCode: Integer;
begin
  AppPath := ExpandConstant('{app}\strider-app.exe');
  if not FileExists(AppPath) then
  begin
    Result := True;
    Exit;
  end;

  StringChangeEx(AppPath, '''', '''''', True);
  Command := '$ErrorActionPreference = ''Stop''; $exe = ''' + AppPath + '''; ' +
    '$running = @(Get-Process -Name strider-app -ErrorAction SilentlyContinue | ' +
    'Where-Object { $_.SessionId -eq (Get-Process -Id $PID).SessionId -and $_.Path -eq $exe }); ' +
    'if ($running.Count -eq 0) { exit 0 }; ' +
    'Start-Process -FilePath $exe -ArgumentList ''--cmd'', ''quit''; ' +
    'foreach ($app in $running) { if (-not $app.WaitForExit(12000)) { exit 1 } }';
  Result := Exec(
    ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
    '-NoProfile -NonInteractive -Command "' + Command + '"',
    '', SW_HIDE, ewWaitUntilTerminated, ExitCode
  ) and (ExitCode = 0);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if RegKeyExists(HKCU, LegacyUninstall) or RegKeyExists(HKLM32, LegacyUninstall) or
     RegKeyExists(HKLM64, LegacyUninstall) then
    Result := 'Remove your previous Strider from Installed apps before installing 1.0. Open striderwm.vercel.app/support/#uninstall for the 2.0.9 permissions fix.'
  else if not StopInstalledStrider then
    Result := 'Quit Strider from the system tray, then try installing again.';
end;

function InitializeUninstall: Boolean;
begin
  Result := StopInstalledStrider;
  if not Result then
    SuppressibleMsgBox('Quit Strider from the system tray, then try uninstalling again.',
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
