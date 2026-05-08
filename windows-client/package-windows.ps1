param(
  [string]$Runtime = "win-x64",
  [string]$Configuration = "Release"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Join-Path $root "ZohoCallLogTray"
$distDir = Join-Path $root "dist"
$publishDir = Join-Path $projectDir "bin\$Configuration\net8.0-windows\$Runtime\publish"
$zipPath = Join-Path $distDir "ZohoCallLogTray-$Runtime.zip"
$installerScript = Join-Path $root "installer\ZohoCallLogTray.iss"
$installerPath = Join-Path $distDir "ZohoCallLogTray-Setup-$Runtime.exe"
$signScript = Join-Path $root "sign-windows.ps1"

New-Item -ItemType Directory -Force -Path $distDir | Out-Null

dotnet publish $projectDir `
  -c $Configuration `
  -r $Runtime `
  --self-contained true `
  /p:PublishSingleFile=true `
  /p:IncludeNativeLibrariesForSelfExtract=true

if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

Compress-Archive -Path (Join-Path $publishDir "ZohoCallLogTray.exe") -DestinationPath $zipPath

Write-Host "Created $zipPath"

$innoCompiler = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if (-not $innoCompiler) {
  $innoCompiler = Get-ChildItem `
    -Path "$env:LOCALAPPDATA\Programs\Inno Setup 6", "C:\Program Files (x86)\Inno Setup 6", "C:\Program Files\Inno Setup 6" `
    -Filter ISCC.exe `
    -ErrorAction SilentlyContinue |
    Select-Object -First 1
}

if ($innoCompiler) {
  $innoCompilerPath = if ($innoCompiler.Source) { $innoCompiler.Source } else { $innoCompiler.FullName }
  & $innoCompilerPath $installerScript
  Write-Host "Created $installerPath"
} else {
  Write-Host "Inno Setup compiler not found. Install Inno Setup to build Setup.exe."
}

if ($env:SIGN_CERT_PFX -and $env:SIGN_CERT_PASSWORD) {
  & $signScript `
    -CertificatePath $env:SIGN_CERT_PFX `
    -CertificatePassword $env:SIGN_CERT_PASSWORD `
    -Files @((Join-Path $publishDir "ZohoCallLogTray.exe"), $installerPath)
} else {
  Write-Host "Skipping code signing. Set SIGN_CERT_PFX and SIGN_CERT_PASSWORD to sign outputs."
}
