# 小说创作工作台 · 启动脚本
# 双击桌面快捷方式时由 PowerShell 调用：启动本地服务并打开浏览器
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

function Show-Tip([string]$msg, [string]$title = '小说创作工作台') {
  try {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show($msg, $title, 'OK', 'Information') | Out-Null
  } catch {
    Write-Host $msg
  }
}

# 1. 找 node：优先 PATH，其次常见安装目录
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  foreach ($p in @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe")) {
    if (Test-Path $p) { $node = $p; break }
  }
}
if (-not $node) {
  Show-Tip '没有检测到 Node.js。请先安装 Node.js（https://nodejs.org/），安装时勾选 Add to PATH，再双击本快捷方式。'
  exit 1
}

# 2. 服务已在运行就直接开浏览器，避免重复启动
$listening = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Start-Process -FilePath $node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Minimized
  # 最多等 15 秒，等端口真正可用再开浏览器
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { break }
  }
}

# 3. 打开默认浏览器
Start-Process 'http://localhost:3000'
