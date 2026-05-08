const { v4: uuidv4 } = require("uuid");
const { authenticateAgent, markAgentOnline, markSocketOffline } = require("./agentsRepository");
const { updateWebhookLog } = require("./logsRepository");

const pendingByEventId = new Map();
const pendingByAgentId = new Map();
const socketAgentIds = new Map();

function createSocketHub(io) {
  io.on("connection", (socket) => {
    socket.on("register_agent", async (payload, respond) => {
      try {
        const agent = await authenticateAgent(payload || {});

        if (!agent) {
          socket.emit("registration_failed", { message: "Invalid agent credentials" });
          if (typeof respond === "function") respond({ ok: false, message: "Invalid credentials" });
          return;
        }

        socket.data.agentId = agent.id;
        socket.data.agentEmail = agent.email;
        socketAgentIds.set(socket.id, agent.id);
        await markAgentOnline(agent.id, socket.id);

        socket.emit("registered", {
          agent_id: agent.id,
          agent_name: agent.agent_name,
          email: agent.email,
          extension: agent.extension
        });
        if (typeof respond === "function") respond({ ok: true });
      } catch (error) {
        socket.emit("registration_failed", { message: "Registration failed" });
        if (typeof respond === "function") respond({ ok: false, message: "Registration failed" });
      }
    });

    socket.on("call_log_opened_ack", async (payload) => {
      const socketEventId = String(payload?.socket_event_id || "");
      const pending = pendingByEventId.get(socketEventId);

      if (!pending || pending.socketId !== socket.id) {
        return;
      }

      clearTimeout(pending.timeout);
      pendingByEventId.delete(socketEventId);
      pendingByAgentId.delete(pending.agentId);

      const status = String(payload?.status || "opened").toLowerCase();
      await updateWebhookLog(pending.webhookLogId, {
        delivery_status: status === "opened" || status === "success" ? "sent" : "failed",
        error_message: status === "opened" || status === "success" ? null : `Client acknowledged status: ${status}`,
        acknowledged_at: new Date()
      });
    });

    socket.on("disconnect", async () => {
      const agentId = socketAgentIds.get(socket.id);
      socketAgentIds.delete(socket.id);
      await markSocketOffline(socket.id);

      if (agentId && pendingByAgentId.has(agentId)) {
        const socketEventId = pendingByAgentId.get(agentId);
        const pending = pendingByEventId.get(socketEventId);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingByEventId.delete(socketEventId);
          pendingByAgentId.delete(agentId);
          await updateWebhookLog(pending.webhookLogId, {
            delivery_status: "failed",
            error_message: "Client disconnected before acknowledgement"
          });
        }
      }
    });
  });

  async function dispatchCallLogToAgent({ agent, webhookLogId, zoho_call_id, call_log_url }) {
    if (!agent.is_online || !agent.socket_id) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "agent_offline",
        error_message: "Matching agent is offline"
      });
      return { delivered: false, status: "agent_offline" };
    }

    const socket = io.sockets.sockets.get(agent.socket_id);
    if (!socket) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "failed",
        error_message: "Agent socket is no longer connected"
      });
      return { delivered: false, status: "failed" };
    }

    if (pendingByAgentId.has(agent.id)) {
      await updateWebhookLog(webhookLogId, {
        delivery_status: "failed",
        error_message: "Agent already has an unacknowledged call-log URL"
      });
      return { delivered: false, status: "failed" };
    }

    const socket_event_id = uuidv4();
    const ackTimeoutMs = Number(process.env.CLIENT_ACK_TIMEOUT_MS || 15000);

    await updateWebhookLog(webhookLogId, {
      delivery_status: "dispatching",
      socket_event_id
    });

    const timeout = setTimeout(async () => {
      pendingByEventId.delete(socket_event_id);
      pendingByAgentId.delete(agent.id);
      await updateWebhookLog(webhookLogId, {
        delivery_status: "failed",
        error_message: `Client acknowledgement timed out after ${ackTimeoutMs}ms`
      });
    }, ackTimeoutMs);

    pendingByEventId.set(socket_event_id, {
      agentId: agent.id,
      socketId: agent.socket_id,
      webhookLogId,
      timeout
    });
    pendingByAgentId.set(agent.id, socket_event_id);

    socket.emit("open_call_log_url", {
      socket_event_id,
      zoho_call_id,
      call_log_url
    });

    return { delivered: true, status: "dispatching", socket_event_id };
  }

  return {
    dispatchCallLogToAgent
  };
}

module.exports = { createSocketHub };
