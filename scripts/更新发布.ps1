param(
  [string]$Message = "更新饭搭日记"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

Write-Host "第一步 运行分享站源码校验"
node share-site/scripts/validate-artifact.mjs

Write-Host "第二步 提交并推送 GitHub"
& "$PSScriptRoot/同步源码.ps1" -Message $Message

Write-Host "第三步 等待当前工作流部署 Sites"
Write-Host "SITE_DEPLOY_REQUIRED=1"
Write-Host "代码和数据仍然分开。数据同步请在饭搭账本内点击发布或同步。"
