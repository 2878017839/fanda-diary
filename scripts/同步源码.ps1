param(
  [string]$Message = "更新饭搭日记"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "未找到 Git" }
if (-not (git remote get-url origin 2>$null)) {
  git remote add origin "https://github.com/2878017839/fanda-diary.git"
}
$status = git status --short
if ($status) {
  git add --all
  git commit -m $Message
} else {
  Write-Host "没有需要提交的源码变化。"
}
git branch -M main
git push -u origin main
Write-Host "源码已同步到 GitHub。公网数据需要在账本内点击发布或同步。"

