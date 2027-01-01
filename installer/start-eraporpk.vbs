Option Explicit

Dim shell, fso, scriptDir, projectDir, envFile, port, line, nodeExe, nextBin, isRunning, cmd, url
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectDir = fso.GetParentFolderName(scriptDir)
port = "5000"

envFile = projectDir & "\.env.local"
If fso.FileExists(envFile) Then
  Dim ts
  Set ts = fso.OpenTextFile(envFile, 1)
  Do While Not ts.AtEndOfStream
    line = Trim(ts.ReadLine)
    If LCase(Left(line, 5)) = "port=" Then
      port = Trim(Mid(line, 6))
    End If
  Loop
  ts.Close
End If

' Utamakan Node.js built-in (runtime\node\node.exe), fallback ke Node.js sistem
nodeExe = projectDir & "\runtime\node\node.exe"
If Not fso.FileExists(nodeExe) Then
  nodeExe = "node"
End If

' Cek apakah server sudah aktif di port target
isRunning = shell.Run("powershell.exe -NoProfile -WindowStyle Hidden -Command ""try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1'," & port & "); $c.Close(); exit 0 } catch { exit 1 }""", 0, True)

If isRunning <> 0 Then
  shell.CurrentDirectory = projectDir
  nextBin = projectDir & "\node_modules\next\dist\bin\next"
  If fso.FileExists(nextBin) Then
    cmd = """" & nodeExe & """ """ & nextBin & """ start -H 0.0.0.0 -p " & port
  Else
    cmd = "cmd.exe /c npm.cmd run start"
  End If
  ' 0 = hidden window (berjalan di latar belakang tanpa pop-up)
  shell.Run cmd, 0, False

  ' Tunggu hingga server siap (maks ~10 detik)
  Dim i
  For i = 1 To 20
    WScript.Sleep 500
    isRunning = shell.Run("powershell.exe -NoProfile -WindowStyle Hidden -Command ""try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1'," & port & "); $c.Close(); exit 0 } catch { exit 1 }""", 0, True)
    If isRunning = 0 Then Exit For
  Next
End If

url = "http://localhost:" & port
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "--no-browser" Then
    WScript.Quit 0
  End If
End If

shell.Run url, 1, False
