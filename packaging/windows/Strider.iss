; Build the app first, then: ISCC.exe packaging\windows\Strider.iss
; scripts/test-installer.mjs overrides these to test without touching a real copy.
#ifndef Exe
  #define Exe "..\..\target\release\strider-app.exe"
#endif
#ifndef AppIdent
  #define AppIdent "app.strider.wm"
  #define AppTitle "Strider"
  #define Scheme "strider"
#endif
#ifndef AppVersion
  #define Major
  #define Minor
  #define Patch
  #define Extra
  #expr GetVersionComponents(Exe, Major, Minor, Patch, Extra)
  #define AppVersion Str(Major) + "." + Str(Minor) + "." + Str(Patch)
#endif

[Setup]
AppId={#AppIdent}
AppName={#AppTitle}
AppVersion={#AppVersion}
AppPublisher=Manikanta Sriram
AppPublisherURL=https://striderwm.vercel.app/
AppSupportURL=https://striderwm.vercel.app/support/
AppUpdatesURL=https://striderwm.vercel.app/release-notes/
DefaultDirName={localappdata}\Programs\{#AppTitle}
UninstallDisplayIcon={app}\strider-app.exe
SetupIconFile=..\..\app\src-tauri\icons\icon.ico
OutputDir=..\..\target\installer
OutputBaseFilename={#AppTitle}_{#AppVersion}_x64-setup
VersionInfoVersion={#AppVersion}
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
Source: "{#Exe}"; DestDir: "{app}"; DestName: "strider-app.exe"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\{#AppTitle}"; Filename: "{app}\strider-app.exe"; Parameters: "--settings"

[Registry]
Root: HKCU; Subkey: "Software\Classes\{#Scheme}"; ValueType: string; ValueData: "URL:Strider"; Flags: uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\Classes\{#Scheme}"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\{#Scheme}\shell\open\command"; ValueType: string; ValueData: """{app}\strider-app.exe"" ""%1"""; Flags: uninsdeletekey

[Run]
Filename: "{app}\strider-app.exe"; Parameters: "--settings"; Description: "Open Strider"; Flags: nowait postinstall skipifsilent

[Code]
const
  LegacyUninstall = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#AppTitle}';
  RunKey = 'Software\Microsoft\Windows\CurrentVersion\Run';

var
  Replacing, Updating: Boolean;

function NewReadyEvent(Security: LongWord; Manual, Initial: Boolean; Name: String): THandle;
  external 'CreateEventW@kernel32.dll stdcall';
function WaitReady(Handle: THandle; Ms: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';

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
  Signal := OpenSetupEvent(2, False, 'Local\{#AppIdent}.CloseForSetup');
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
    if ((Attempt = 10) and (not Sent)) or ((Attempt = 40) and Sent) then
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
  Replacing := FileExists(ExpandConstant('{app}\strider-app.exe'));
  Updating := ExpandConstant('{param:STRIDERUPDATE|0}') = '1';
  if Updating and (not Replacing) then
    Result := 'No previous installation found.'
  else if RegKeyExists(HKCU, LegacyUninstall) or RegKeyExists(HKLM32, LegacyUninstall) or
     RegKeyExists(HKLM64, LegacyUninstall) then
    Result := 'Remove your previous Strider from Installed apps first. Open striderwm.vercel.app/support/#uninstall for removal help.'
  else if not StopInstalledStrider then
    Result := 'Windows cannot replace strider-app.exe. Check file permissions or close the program holding it, then retry.'
  else if Updating and not CopyFile(ExpandConstant('{app}\strider-app.exe'), ExpandConstant('{tmp}\previous.exe'), False) then
    Result := 'Could not preserve the installed version. Update cancelled.';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Ready: THandle;
  Exe, Args: String;
  Code: Integer;
  Healthy, Reopen: Boolean;
begin
  if (CurStep <> ssPostInstall) or not Updating then Exit;
  Exe := ExpandConstant('{app}\strider-app.exe');
  Reopen := ExpandConstant('{param:STRIDEROPEN|0}') = '1';
  if Reopen then Args := '--updated --settings' else Args := '--updated --probe';
  Ready := NewReadyEvent(0, False, False, 'Local\{#AppIdent}.UpdateReady');
  Healthy := False;
  if Ready <> 0 then
  begin
    if Exec(Exe, Args, ExpandConstant('{app}'), SW_SHOWNORMAL, ewNoWait, Code) then
      Healthy := WaitReady(Ready, 30000) = 0;
    ReleaseFile(Ready);
  end;
  if Healthy then
    Log('Strider update health check passed.')
  else begin
    if StopInstalledStrider and CopyFile(ExpandConstant('{tmp}\previous.exe'), Exe, False) then begin
      Log('Restored the previous executable after a failed startup.');
      if Reopen then Exec(Exe, '--settings', '', SW_SHOWNORMAL, ewNoWait, Code);
    end else begin
      CopyFile(ExpandConstant('{tmp}\previous.exe'), ExpandConstant('{app}\Strider-recovery.bak'), False);
      Log('Automatic restore failed. Run the previous installer.');
    end;
    RaiseException('Strider did not start after updating. Check the setup log.');
  end;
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
