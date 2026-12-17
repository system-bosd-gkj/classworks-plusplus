#requires -version 5.1
<#
  Classworks++ CDI 卸载器：删除程序目录、快捷方式与注册表登记。
  默认保留用户数据（浏览器存储位于 %APPDATA%），加 -PurgeData 可一并删除。
#>
param(
  [switch]$Silent,
  [switch]$PurgeData
)

$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms

$appName = 'Classworks++'
$exeName = 'Classworks++ CDI.exe'
$installDir = $PSScriptRoot
$uninstallKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ClassworksPP-CDI'

if (-not $Silent) {
  $answer = [System.Windows.Forms.MessageBox]::Show(
    "确定要卸载 $appName 吗？`r`n`r`n程序目录：$installDir`r`n用户数据（作业记录）将保留。",
    '卸载 Classworks++',
    'YesNo',
    'Question'
  )
  if ($answer -ne 'Yes') { exit 0 }
}

$exePath = Join-Path $installDir $exeName
$processName = [System.IO.Path]::GetFileNameWithoutExtension($exeName)
Get-Process -Name $processName | Stop-Process -Force

$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
Remove-Item -LiteralPath (Join-Path $desktop "$appName CDI-202612-Beta-1.lnk") -Force
Remove-Item -LiteralPath (Join-Path $startup "$appName.lnk") -Force
Remove-Item -LiteralPath (Join-Path $startMenu "Classworks++\$appName.lnk") -Force
Remove-Item -LiteralPath (Join-Path $startMenu 'Classworks++') -Force
Remove-Item -LiteralPath $uninstallKey -Recurse -Force

if ($PurgeData) {
  Remove-Item -LiteralPath (Join-Path $env:APPDATA $appName) -Recurse -Force
  Remove-Item -LiteralPath (Join-Path $env:APPDATA 'Classworks++ CDI') -Recurse -Force
}

# 删除程序目录：脚本已解析完毕，通常可直接删除；若文件被占用则交给延迟批处理
try {
  Remove-Item -LiteralPath $installDir -Recurse -Force -ErrorAction Stop
} catch {
  $cleanup = Join-Path $env:TEMP ("cw-cdi-uninstall-" + [Guid]::NewGuid().ToString('N') + '.bat')
  @"
@echo off
ping 127.0.0.1 -n 3 >nul
rmdir /s /q "$installDir"
del /f /q "%~f0" >nul 2>nul
"@ | Set-Content -LiteralPath $cleanup -Encoding Default
  Start-Process -FilePath 'cmd.exe' -ArgumentList "/c `"$cleanup`"" -WindowStyle Hidden
}

if (-not $Silent) {
  [System.Windows.Forms.MessageBox]::Show("已卸载 $appName。", '卸载完成') | Out-Null
}
