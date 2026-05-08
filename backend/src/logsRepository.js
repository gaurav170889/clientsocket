const { pool } = require("./db");

async function createWebhookLog({
  zoho_call_id,
  agent_email,
  extension,
  call_log_url,
  delivery_status,
  error_message,
  socket_event_id,
  received_payload_json
}) {
  const [result] = await pool.execute(
    `INSERT INTO webhook_logs
      (zoho_call_id, agent_email, extension, call_log_url, delivery_status, error_message, socket_event_id, received_payload_json)
     VALUES
      (:zoho_call_id, :agent_email, :extension, :call_log_url, :delivery_status, :error_message, :socket_event_id, :received_payload_json)`,
    {
      zoho_call_id: zoho_call_id || null,
      agent_email: agent_email || null,
      extension: extension || null,
      call_log_url: call_log_url || null,
      delivery_status,
      error_message: error_message || null,
      socket_event_id: socket_event_id || null,
      received_payload_json: JSON.stringify(received_payload_json || {})
    }
  );

  return result.insertId;
}

async function updateWebhookLog(id, fields) {
  const allowed = ["delivery_status", "error_message", "socket_event_id", "acknowledged_at", "agent_email", "extension"];
  const entries = Object.entries(fields).filter(([key]) => allowed.includes(key));

  if (!entries.length) return;

  const setSql = entries.map(([key]) => `${key} = :${key}`).join(", ");
  await pool.execute(`UPDATE webhook_logs SET ${setSql} WHERE id = :id`, {
    id,
    ...Object.fromEntries(entries)
  });
}

async function listWebhookLogs(limit = 100) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const [rows] = await pool.query(
    `SELECT id, zoho_call_id, agent_email, extension, call_log_url, delivery_status,
            error_message, socket_event_id, created_at, updated_at, acknowledged_at
     FROM webhook_logs
     ORDER BY id DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
}

module.exports = {
  createWebhookLog,
  listWebhookLogs,
  updateWebhookLog
};
