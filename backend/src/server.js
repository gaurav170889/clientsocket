require("dotenv").config();

const cors = require("cors");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { findAgentForWebhook, findAgentSessionByEmail, listAgents } = require("./agentsRepository");
const { createWebhookLog, listWebhookLogs, updateWebhookLog } = require("./logsRepository");
const { pool } = require("./db");
const { redactPayload } = require("./security");
const { createSocketHub } = require("./socketHub");
const { parseZohoPayload } = require("./zohoPayload");
const { getUserEmailById } = require("./zohoClient");
const { getCachedZohoUserEmail, saveZohoUserEmail } = require("./zohoUsersRepository");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"]
  }
});

const socketHub = createSocketHub(io);

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

function requireZohoSecret(req, res, next) {
  const expectedSecret = process.env.ZOHO_WEBHOOK_SECRET;

  if (!expectedSecret) {
    return next();
  }

  const suppliedSecret = req.get("x-webhook-secret") || req.query.secret || req.body?.webhook_secret;

  if (suppliedSecret !== expectedSecret) {
    return res.status(401).json({ error: "Invalid webhook secret" });
  }

  return next();
}

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, service: "zoho-call-log-popup", database: "ok", uptime_seconds: process.uptime() });
  } catch {
    res.status(503).json({ ok: false, database: "unavailable" });
  }
});

app.get("/agents", async (_req, res, next) => {
  try {
    res.json(await listAgents());
  } catch (error) {
    next(error);
  }
});

app.get("/logs", async (req, res, next) => {
  try {
    res.json(await listWebhookLogs(req.query.limit));
  } catch (error) {
    next(error);
  }
});

app.post("/webhook/zoho-call-log", requireZohoSecret, async (req, res, next) => {
  let webhookLogId;

  try {
    const parsed = parseZohoPayload(req.body);
    webhookLogId = await createWebhookLog({
      ...parsed,
      delivery_status: "received",
      received_payload_json: redactPayload(req.body)
    });

    if (!shouldDispatchCall(parsed)) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "ignored",
        error_message: `Ignored calltype=${parsed.call_type || "(empty)"}, callresult=${parsed.call_result || "(empty)"}`
      });
      return res.status(202).json({
        ok: true,
        delivery_status: "ignored",
        log_id: webhookLogId,
        reason: "Only Outbound calls with Successful result are sent to the Windows client."
      });
    }

    let resolvedAgentEmail = parsed.agent_email;

    if (resolvedAgentEmail && parsed.call_owner_id) {
      await saveZohoUserEmail(parsed.call_owner_id, resolvedAgentEmail);
    }

    if (!resolvedAgentEmail && parsed.call_owner_id) {
      resolvedAgentEmail = await getCachedZohoUserEmail(parsed.call_owner_id);
      await updateWebhookLog(webhookLogId, { agent_email: resolvedAgentEmail || null });
    }

    if (!resolvedAgentEmail && parsed.call_owner_id) {
      resolvedAgentEmail = await getUserEmailById(parsed.call_owner_id);
      await saveZohoUserEmail(parsed.call_owner_id, resolvedAgentEmail);
      await updateWebhookLog(webhookLogId, { agent_email: resolvedAgentEmail || null });
    }

    const agent = await findAgentSessionByEmail(resolvedAgentEmail) || await findAgentForWebhook({
      email: resolvedAgentEmail || parsed.agent_email,
      extension: parsed.extension,
      agent_name: parsed.agent_name
    });

    if (!agent) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "no_agent",
        error_message: resolvedAgentEmail
          ? `No matching agent_socket_sessions row found for ${resolvedAgentEmail}`
          : "No matching agent found by email and agent_ext"
      });
      return res.status(202).json({ ok: true, delivery_status: "no_agent", log_id: webhookLogId });
    }

    const dispatch = await socketHub.dispatchCallLogToAgent({
      agent,
      webhookLogId,
      zoho_call_id: parsed.zoho_call_id,
      call_log_url: parsed.call_log_url
    });

    return res.status(202).json({
      ok: true,
      log_id: webhookLogId,
      delivery_status: dispatch.status,
      socket_event_id: dispatch.socket_event_id
    });
  } catch (error) {
    if (webhookLogId) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "failed",
        error_message: error.message
      });
    }
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;
  if (statusCode >= 500) {
    console.error(error);
  }
  res.status(statusCode).json({ error: error.message || "Internal server error" });
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
  console.log(`Zoho call-log popup backend listening on port ${port}`);
});

function shouldDispatchCall(parsed) {
  return isSameValue(parsed.call_type, "Outbound") && isSameValue(parsed.call_result, "Successful");
}

function isSameValue(actual, expected) {
  return String(actual || "").trim().toLowerCase() === expected.toLowerCase();
}
