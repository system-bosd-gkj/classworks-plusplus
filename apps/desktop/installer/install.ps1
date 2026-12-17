#requires -version 5.1
<#
  Classworks++ CDI 图形安装器（无需管理员权限）
  仅安装到当前用户目录，创建开始菜单/桌面快捷方式。
#>
param(
  [switch]$Silent,
  [string]$InstallDir = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$script:AppName    = 'Classworks++'
$script:Channel    = 'CDI-202612-Beta-1'
$script:ExeName    = 'Classworks++ CDI.exe'
$script:SourceDir  = $PSScriptRoot
$script:DefaultDir = if ($InstallDir) { $InstallDir } else { Join-Path $env:LOCALAPPDATA 'ClassworksCDI' }
$script:UninstallKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ClassworksPP-CDI'

function Get-AppExePath([string]$dir) { Join-Path $dir $script:ExeName }

function New-Shortcut([string]$linkPath, [string]$targetPath, [string]$workDir, [string]$description) {
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($linkPath)
  $shortcut.TargetPath = $targetPath
  $shortcut.WorkingDirectory = $workDir
  $shortcut.Description = $description
  $shortcut.IconLocation = "$targetPath,0"
  $shortcut.Save()
}

function Copy-AppFiles([string]$destination) {
  $skip = @('install.ps1', 'install.bat', 'uninstall.ps1', 'uninstall.bat', 'README.txt', '安装.bat', '卸载.bat')
  if (-not (Test-Path $destination)) { New-Item -ItemType Directory -Path $destination -Force | Out-Null }
  Get-ChildItem -LiteralPath $script:SourceDir -Force | Where-Object { $skip -notcontains $_.Name } | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $destination -Recurse -Force
  }
}

function Register-UninstallEntry([string]$dir) {
  if (-not (Test-Path $script:UninstallKey)) { New-Item -Path $script:UninstallKey -Force | Out-Null }
  $exe = Get-AppExePath $dir
  $uninstallScript = Join-Path $dir 'uninstall.ps1'
  Set-ItemProperty -Path $script:UninstallKey -Name 'DisplayName'     -Value "$($script:AppName) $($script:Channel)"
  Set-ItemProperty -Path $script:UninstallKey -Name 'DisplayVersion'  -Value '1.0.0'
  Set-ItemProperty -Path $script:UninstallKey -Name 'InstallLocation' -Value $dir
  Set-ItemProperty -Path $script:UninstallKey -Name 'DisplayIcon'     -Value $exe
  Set-ItemProperty -Path $script:UninstallKey -Name 'Publisher'       -Value 'Classworks++'
  Set-ItemProperty -Path $script:UninstallKey -Name 'UninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$uninstallScript`""
  Set-ItemProperty -Path $script:UninstallKey -Name 'NoModify'        -Value 1 -Type DWord
  Set-ItemProperty -Path $script:UninstallKey -Name 'NoRepair'        -Value 1 -Type DWord
}

function Invoke-Install([string]$dir, [bool]$desktopShortcut, [bool]$autoStart, [bool]$runAfter) {
  $target = Get-AppExePath $dir
  if (Test-Path $target) { Get-Process -Name ([System.IO.Path]::GetFileNameWithoutExtension($script:ExeName)) -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue }
  Copy-AppFiles $dir
  Copy-Item -LiteralPath (Join-Path $script:SourceDir 'uninstall.ps1') -Destination $dir -Force -ErrorAction SilentlyContinue

  $startMenuDir = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Classworks++'
  if (-not (Test-Path $startMenuDir)) { New-Item -ItemType Directory -Path $startMenuDir -Force | Out-Null }
  New-Shortcut (Join-Path $startMenuDir "$($script:AppName).lnk") $target $dir "$($script:AppName) $($script:Channel)"

  $desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) "$($script:AppName) $($script:Channel).lnk"
  if ($desktopShortcut) {
    New-Shortcut $desktopLink $target $dir "$($script:AppName) $($script:Channel)"
  } elseif (Test-Path $desktopLink) {
    Remove-Item -LiteralPath $desktopLink -Force
  }

  $startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) "$($script:AppName).lnk"
  if ($autoStart) {
    New-Shortcut $startupLink $target $dir "$($script:AppName) 开机启动"
  } elseif (Test-Path $startupLink) {
    Remove-Item -LiteralPath $startupLink -Force
  }

  Register-UninstallEntry $dir
  if ($runAfter) { Start-Process -FilePath $target -WorkingDirectory $dir }
}

if ($Silent) {
  Invoke-Install $script:DefaultDir $true $false $true
  exit 0
}

# ---------- GUI ----------
$form = New-Object System.Windows.Forms.Form
$form.Text = "安装 $($script:AppName) $($script:Channel)"
$form.ClientSize = New-Object System.Drawing.Size(540, 400)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(243, 243, 243)
$form.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)

$title = New-Object System.Windows.Forms.Label
$title.Text = $script:AppName
$title.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 18, [System.Drawing.FontStyle]::Bold)
$title.Location = New-Object System.Drawing.Point(24, 20)
$title.Size = New-Object System.Drawing.Size(480, 34)
$form.Controls.Add($title)

$subtitle = New-Object System.Windows.Forms.Label
$subtitle.Text = "$($script:Channel) · 离线 U 盘安装包"
$subtitle.ForeColor = [System.Drawing.Color]::FromArgb(0, 103, 192)
$subtitle.Location = New-Object System.Drawing.Point(26, 58)
$subtitle.Size = New-Object System.Drawing.Size(480, 20)
$form.Controls.Add($subtitle)

$desc = New-Object System.Windows.Forms.Label
$desc.Text = "将完整离线资源复制到本机，并创建开始菜单快捷方式。`r`n无需管理员权限，不会修改系统目录。"
$desc.ForeColor = [System.Drawing.Color]::FromArgb(92, 92, 92)
$desc.Location = New-Object System.Drawing.Point(26, 86)
$desc.Size = New-Object System.Drawing.Size(480, 40)
$form.Controls.Add($desc)

$pathLabel = New-Object System.Windows.Forms.Label
$pathLabel.Text = '安装位置'
$pathLabel.Location = New-Object System.Drawing.Point(26, 140)
$pathLabel.Size = New-Object System.Drawing.Size(480, 20)
$form.Controls.Add($pathLabel)

$pathBox = New-Object System.Windows.Forms.TextBox
$pathBox.Text = $script:DefaultDir
$pathBox.Location = New-Object System.Drawing.Point(28, 164)
$pathBox.Size = New-Object System.Drawing.Size(392, 26)
$form.Controls.Add($pathBox)

$browse = New-Object System.Windows.Forms.Button
$browse.Text = '浏览…'
$browse.Location = New-Object System.Drawing.Point(428, 163)
$browse.Size = New-Object System.Drawing.Size(84, 28)
$browse.Add_Click({
  $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
  $dialog.Description = '选择安装目录'
  $dialog.SelectedPath = $pathBox.Text
  if ($dialog.ShowDialog() -eq 'OK') { $pathBox.Text = $dialog.SelectedPath }
})
$form.Controls.Add($browse)

$desktopCheck = New-Object System.Windows.Forms.CheckBox
$desktopCheck.Text = '创建桌面快捷方式'
$desktopCheck.Checked = $true
$desktopCheck.Location = New-Object System.Drawing.Point(28, 204)
$desktopCheck.Size = New-Object System.Drawing.Size(220, 24)
$form.Controls.Add($desktopCheck)

$autoCheck = New-Object System.Windows.Forms.CheckBox
$autoCheck.Text = '开机自动启动'
$autoCheck.Checked = $false
$autoCheck.Location = New-Object System.Drawing.Point(260, 204)
$autoCheck.Size = New-Object System.Drawing.Size(180, 24)
$form.Controls.Add($autoCheck)

$runCheck = New-Object System.Windows.Forms.CheckBox
$runCheck.Text = '安装完成后立即运行'
$runCheck.Checked = $true
$runCheck.Location = New-Object System.Drawing.Point(28, 232)
$runCheck.Size = New-Object System.Drawing.Size(220, 24)
$form.Controls.Add($runCheck)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(28, 272)
$progress.Size = New-Object System.Drawing.Size(484, 12)
$progress.Style = 'Marquee'
$progress.MarqueeAnimationSpeed = 0
$form.Controls.Add($progress)

$status = New-Object System.Windows.Forms.Label
$status.Text = '准备就绪'
$status.ForeColor = [System.Drawing.Color]::FromArgb(92, 92, 92)
$status.Location = New-Object System.Drawing.Point(28, 292)
$status.Size = New-Object System.Drawing.Size(484, 22)
$form.Controls.Add($status)

$installBtn = New-Object System.Windows.Forms.Button
$installBtn.Text = '安装'
$installBtn.Location = New-Object System.Drawing.Point(322, 340)
$installBtn.Size = New-Object System.Drawing.Size(90, 32)
$installBtn.BackColor = [System.Drawing.Color]::FromArgb(0, 103, 192)
$installBtn.ForeColor = [System.Drawing.Color]::White
$installBtn.FlatStyle = 'Flat'
$installBtn.FlatAppearance.BorderSize = 0
$form.Controls.Add($installBtn)

$cancelBtn = New-Object System.Windows.Forms.Button
$cancelBtn.Text = '取消'
$cancelBtn.Location = New-Object System.Drawing.Point(420, 340)
$cancelBtn.Size = New-Object System.Drawing.Size(90, 32)
$cancelBtn.Add_Click({ $form.Close() })
$form.Controls.Add($cancelBtn)
$form.AcceptButton = $installBtn
$form.CancelButton = $cancelBtn

$installBtn.Add_Click({
  $dir = $pathBox.Text.Trim()
  if ([string]::IsNullOrWhiteSpace($dir)) {
    [System.Windows.Forms.MessageBox]::Show('请填写安装位置。', '提示') | Out-Null
    return
  }
  $root = [System.IO.Path]::GetPathRoot($dir)
  if ([string]::IsNullOrWhiteSpace($root)) {
    [System.Windows.Forms.MessageBox]::Show('安装位置无效，请选择完整路径。', '提示') | Out-Null
    return
  }
  $installBtn.Enabled = $false
  $browse.Enabled = $false
  $progress.MarqueeAnimationSpeed = 30
  $status.Text = '正在复制文件…'
  $form.Refresh()
  try {
    Invoke-Install $dir $desktopCheck.Checked $autoCheck.Checked $runCheck.Checked
    $progress.MarqueeAnimationSpeed = 0
    $progress.Style = 'Continuous'
    $progress.Value = 100
    $status.Text = "安装完成：$dir"
    [System.Windows.Forms.MessageBox]::Show("安装完成。`r`n`r`n程序位置：$dir`r`n开始菜单：Classworks++`r`n`r`n以后可从开始菜单或桌面快捷方式启动。", '安装成功') | Out-Null
    $form.Close()
  } catch {
    $progress.MarqueeAnimationSpeed = 0
    $status.Text = '安装失败'
    [System.Windows.Forms.MessageBox]::Show("安装失败：`r`n$($_.Exception.Message)", '错误', 'OK', 'Error') | Out-Null
    $installBtn.Enabled = $true
    $browse.Enabled = $true
  }
})

[void]$form.ShowDialog()
