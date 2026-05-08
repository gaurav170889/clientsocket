param(
  [Parameter(Mandatory = $true)]
  [string]$CertificatePath,

  [Parameter(Mandatory = $true)]
  [string]$CertificatePassword,

  [string[]]$Files,
  [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $Files -or $Files.Count -eq 0) {
  $Files = @(
    (Join-Path $root "ZohoCallLogTray\bin\Release\net8.0-windows\win-x64\publish\ZohoCallLogTray.exe"),
    (Join-Path $root "dist\ZohoCallLogTray-Setup-win-x64.exe")
  )
}

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
  $signtool = Get-ChildItem `
    -Path "C:\Program Files (x86)\Windows Kits", "C:\Program Files\Windows Kits" `
    -Recurse `
    -Filter signtool.exe `
    -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match "\\x64\\signtool\.exe$" } |
    Select-Object -First 1
}

if (-not $signtool) {
  throw "signtool.exe was not found. Install Windows SDK signing tools."
}

$signtoolPath = if ($signtool.Source) { $signtool.Source } else { $signtool.FullName }

foreach ($file in $Files) {
  if (-not (Test-Path $file)) {
    throw "File not found: $file"
  }

  & $signtoolPath sign `
    /f $CertificatePath `
    /p $CertificatePassword `
    /fd SHA256 `
    /tr $TimestampUrl `
    /td SHA256 `
    $file

  & $signtoolPath verify /pa /v $file
}
