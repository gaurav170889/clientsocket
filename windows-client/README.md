# Zoho Call Log Tray Client

Lightweight Windows tray app that connects to the backend over Socket.IO, authenticates as an agent, listens for call-log URLs, opens them in the default browser, and sends an acknowledgement back to the server.

## Requirements

- Windows 10 or newer
- .NET 8 SDK for development
- Access to the backend server URL
- Agent email and extension from the DialerWave `agent` table

## Build

```powershell
cd windows-client\ZohoCallLogTray
dotnet restore
dotnet build -c Release
```

Run during development:

```powershell
dotnet run
```

Publish as a single-file Windows executable:

```powershell
dotnet publish -c Release -r win-x64 --self-contained true `
  /p:PublishSingleFile=true `
  /p:IncludeNativeLibrariesForSelfExtract=true
```

The published executable will be under `bin\Release\net8.0-windows\win-x64\publish`.

## Configuration

On first launch, the settings window opens automatically. You can also double-click the tray icon or choose `Settings`.

Fields:

- `Server URL`: backend URL, for example `http://localhost:3000` or `https://crm-popup.example.com`
- `Agent email`: `agent.email` from the DialerWave database
- `Extension`: `agent.agent_ext` from the DialerWave database
- `Start with Windows`: stores a per-user startup entry in the Windows registry

Configuration is stored at:

```text
%APPDATA%\ZohoCallLogTray\config.json
```

Local logs are stored at:

```text
%APPDATA%\ZohoCallLogTray\client.log
```

## Runtime Behavior

1. The app starts in the Windows notification area.
2. It connects to the backend using Socket.IO WebSocket transport.
3. It emits `register_agent` with email and extension.
4. It listens for `open_call_log_url`.
5. It opens the call-log URL in the default browser using Windows shell execution.
6. It emits `call_log_opened_ack` with the `socket_event_id` and status.
7. It reconnects automatically when disconnected.

## Installation Notes

For production distribution, publish a single-file EXE or wrap the published output with an installer such as WiX Toolset, Inno Setup, or MSIX. Code signing is recommended so Windows users see a trusted publisher.

Build the portable zip and Inno Setup installer:

```powershell
cd windows-client
.\package-windows.ps1
```

Outputs:

- `dist\ZohoCallLogTray-win-x64.zip`
- `dist\ZohoCallLogTray-Setup-win-x64.exe`

To sign the app and installer, set certificate env vars before packaging:

```powershell
$env:SIGN_CERT_PFX="C:\path\to\code-signing-certificate.pfx"
$env:SIGN_CERT_PASSWORD="certificate-password"
.\package-windows.ps1
```

You can also sign after building:

```powershell
.\sign-windows.ps1 `
  -CertificatePath "C:\path\to\code-signing-certificate.pfx" `
  -CertificatePassword "certificate-password"
```
