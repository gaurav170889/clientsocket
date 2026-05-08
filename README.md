# Zoho CRM Call-Log Popup System

Complete working starter system for showing Zoho CRM call-log records to the correct Windows agent in real time.

## Project Layout

```text
backend/                  Node.js, Express, Socket.IO, MySQL
windows-client/           C# .NET Windows tray app
```

## Local Run

### 1. Start MySQL

Create the database and schema:

```sql
CREATE DATABASE zoho_call_popup CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zoho_call_popup;
SOURCE backend/database/001_create_tables.sql;
```

### 2. Configure Backend

```powershell
cd backend
npm install
copy .env.example .env
```

Edit `.env` and set your MySQL credentials plus `ZOHO_WEBHOOK_SECRET`.

Start the server:

```powershell
npm start
```

### 3. Create an Agent

```powershell
curl -X POST http://localhost:3000/agents `
  -H "Content-Type: application/json" `
  -d "{\"agent_name\":\"Agent One\",\"email\":\"agent1@example.com\",\"extension\":\"101\",\"api_token\":\"agent-secret-token\"}"
```

### 4. Configure Windows Client

Build and run:

```powershell
cd windows-client\ZohoCallLogTray
dotnet restore
dotnet run
```

Use these settings:

```text
Server URL: http://localhost:3000
Agent email: agent1@example.com
Extension: 101
API token: agent-secret-token
```

The tray icon should show a connected state after successful registration.

### 5. Send Test Webhook

```powershell
cd backend
curl -X POST http://localhost:3000/webhook/zoho-call-log `
  -H "Content-Type: application/json" `
  -H "x-webhook-secret: your-secret-from-env" `
  --data-binary "@samples/zoho-call-log-webhook.json"
```

Expected result:

- Backend creates a `webhook_logs` row.
- Backend sends `open_call_log_url` to the connected agent.
- Windows client opens the URL in the default browser.
- Windows client sends `call_log_opened_ack`.
- Backend marks the log as `sent`.

Check state:

```powershell
curl http://localhost:3000/agents
curl http://localhost:3000/logs
```

## Zoho Webhook Setup

Configure Zoho CRM to call:

```text
POST https://your-domain.example/webhook/zoho-call-log
Header: x-webhook-secret: your-long-random-secret
Content-Type: application/json
```

The backend parser accepts common payload shapes. The sample payload is in:

```text
backend/samples/zoho-call-log-webhook.json
```

Required logical fields:

- call log ID
- agent email or extension
- call log URL

## Production Deployment Notes

- Use HTTPS for both webhook and Socket.IO traffic.
- Run the Node server with PM2:

```powershell
pm2 start backend/src/server.js --name zoho-call-popup
pm2 save
```

- Put Nginx in front of the backend and allow WebSocket upgrades:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

- Protect `/agents` and `/logs` with admin authentication before internet exposure.
- Use strong unique agent API tokens.
- Use a Windows installer or publish the client as a signed single-file EXE.
- For multiple backend instances, use Socket.IO Redis adapter, sticky sessions, and shared pending-delivery coordination.
