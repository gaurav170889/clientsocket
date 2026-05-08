# Zoho CRM Call-Log Popup Backend

Node.js backend that receives Zoho CRM call-log webhooks, matches an agent against the DialerWave `agent` table by `email` and `agent_ext`, then sends the call-log URL to that agent's connected Windows tray app through Socket.IO.

## Features

- Express REST API
- Socket.IO real-time client channel
- MySQL persistence for socket sessions and webhook delivery logs
- Shared-secret validation for Zoho webhook requests
- Zoho CRM user lookup from `callownerid` to agent email
- Local `callownerid` to email cache to avoid repeated Zoho API calls
- Windows client registration by `agent.email` and `agent.agent_ext`
- One in-flight call-log URL per connected agent
- Client acknowledgement tracking with timeout handling
- Tokens are hashed before storage and never returned by API responses

## Setup

```powershell
cd backend
npm install
copy .env.example .env
```

Create the popup support tables in your existing DialerWave database:

```sql
USE your_dialerwave_database;
SOURCE database/001_create_tables.sql;
```

Update `.env`:

```text
PORT=3000
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=your-password
DB_NAME=your_dialerwave_database
ZOHO_WEBHOOK_SECRET=use-a-long-random-secret
ZOHO_CREDENTIALS_DIR=./zoho
ZOHO_ACCOUNTS_DOMAIN=https://accounts.zoho.com
ZOHO_API_DOMAIN=https://www.zohoapis.com
ZOHO_CRM_API_VERSION=v2.1
CLIENT_ACK_TIMEOUT_MS=15000
CORS_ORIGIN=*
```

Put these Zoho OAuth credential files in `backend/zoho` unless `ZOHO_CREDENTIALS_DIR` points somewhere else:

- `clientid.txt`
- `clientsecret.txt`
- `zoho_refresh_token.txt`
- `zoho_access_token.txt`

Start the server:

```powershell
npm start
```

## API

### Health

```powershell
curl http://localhost:3000/health
```

### List Agents

```powershell
curl http://localhost:3000/agents
```

### List Logs

```powershell
curl "http://localhost:3000/logs?limit=50"
```

### Test Zoho Webhook

```powershell
curl -X POST http://localhost:3000/webhook/zoho-call-log `
  -H "Content-Type: application/json" `
  -H "x-webhook-secret: use-a-long-random-secret" `
  --data-binary "@samples/zoho-call-log-webhook.json"
```

The endpoint accepts common Zoho-shaped fields including `callid`, `callownerid`, `agent_email`, `agent_ext`, and `call_log_url`. If `agent_email` is missing and `callownerid` is present, the backend first checks `zoho_user_email_cache`; on a cache miss it calls Zoho CRM Users API, saves the resolved email, then matches that email in `agent_socket_sessions`. If `call_log_url` is missing, the backend builds it from `ZOHO_CRM_ORG_ID` and `callid`.

## Socket.IO Contract

Client emits:

- `register_agent`: `{ "email": "agent1@example.com", "extension": "101" }`
- `call_log_opened_ack`: `{ "socket_event_id": "uuid", "status": "opened" }`

Server emits:

- `registered`
- `registration_failed`
- `open_call_log_url`: `{ "socket_event_id": "uuid", "zoho_call_id": "583...", "call_log_url": "https://..." }`

## Delivery Statuses

- `received`: webhook stored
- `dispatching`: Socket.IO event sent, waiting for client acknowledgement
- `sent`: client acknowledged the URL was opened
- `agent_offline`: matching agent was offline
- `no_agent`: no matching agent found
- `failed`: delivery failed or acknowledgement timed out

## Production Notes

- Put the service behind HTTPS. Zoho and Windows clients should connect to `https://your-domain`.
- Run Node with PM2:

```powershell
pm2 start src/server.js --name zoho-call-popup
pm2 save
```

- Use Nginx as a reverse proxy and include WebSocket upgrade headers:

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

- For multi-server scaling, use sticky sessions or the Socket.IO Redis adapter, and move pending-delivery coordination into shared storage.
- Restrict `/agents` and `/logs` behind admin authentication before exposing this service publicly.
