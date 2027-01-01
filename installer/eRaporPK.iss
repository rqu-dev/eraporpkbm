; Script Inno Setup opsional untuk eRapor PK
; Kompilasi dengan: iscc installer\eRaporPK.iss

[Setup]
AppName=eRapor PK
AppVersion=1.0.0
AppPublisher=PKBM
DefaultDirName=C:\eraporpkbm
DefaultGroupName=eRapor PK
OutputDir=dist
OutputBaseFilename=eRaporPK-Setup-Wizard
Compression=lzma
SolidCompression=yes
PrivilegesRequired=lowest

[Files]
Source: "install-windows.ps1"; DestDir: "{app}\installer"; Flags: ignoreversion
Source: "start-eraporpk.bat"; DestDir: "{app}\installer"; Flags: ignoreversion
Source: "stop-eraporpk.bat"; DestDir: "{app}\installer"; Flags: ignoreversion
Source: "README-WINDOWS.md"; DestDir: "{app}\installer"; Flags: ignoreversion

[Icons]
Name: "{group}\eRapor PK"; Filename: "{app}\installer\start-eraporpk.bat"
Name: "{group}\Hentikan eRapor PK"; Filename: "{app}\installer\stop-eraporpk.bat"
Name: "{commondesktop}\eRapor PK"; Filename: "{app}\installer\start-eraporpk.bat"

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\install-windows.ps1"""; StatusMsg: "Menyiapkan eRapor PK..."; Flags: waituntilterminated
