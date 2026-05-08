const { pool } = require("./db");
const { normalizeEmail, normalizeExtension } = require("./security");

let sessionTableReady = false;

async function ensureSessionTable() {
  if (sessionTableReady) return;

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS agent_socket_sessions (
      email VARCHAR(255) NOT NULL,
      agent_ext VARCHAR(64) NOT NULL,
      socket_id VARCHAR(255) NULL,
      is_online TINYINT(1) NOT NULL DEFAULT 0,
      last_seen TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (email, agent_ext),
      KEY idx_agent_socket_sessions_socket_id (socket_id),
      KEY idx_agent_socket_sessions_online (is_online)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  sessionTableReady = true;
}

async function listAgents() {
  await ensureSessionTable();

  const [rows] = await pool.execute(
    `SELECT a.email,
            a.agent_ext AS extension,
            COALESCE(s.is_online, 0) AS is_online,
            s.socket_id,
            s.last_seen
     FROM agent a
     LEFT JOIN agent_socket_sessions s
       ON s.email = LOWER(TRIM(a.email))
      AND s.agent_ext = TRIM(a.agent_ext)
     ORDER BY a.email ASC, a.agent_ext ASC`
  );
  return rows.map(mapAgentRow);
}

async function findAgentForWebhook({ email, extension, agent_name }) {
  await ensureSessionTable();

  const cleanEmail = normalizeEmail(email);
  const cleanExtension = normalizeExtension(extension);
  const cleanAgentName = String(agent_name || "").trim();

  if (cleanEmail && cleanExtension) {
    const [rows] = await pool.execute(
      `SELECT a.email,
              a.agent_ext AS extension,
              COALESCE(s.is_online, 0) AS is_online,
              s.socket_id,
              s.last_seen
       FROM agent a
       LEFT JOIN agent_socket_sessions s
         ON s.email = LOWER(TRIM(a.email))
        AND s.agent_ext = TRIM(a.agent_ext)
       WHERE LOWER(TRIM(a.email)) = :email
         AND TRIM(a.agent_ext) = :extension
       LIMIT 1`,
      { email: cleanEmail, extension: cleanExtension }
    );
    if (rows[0]) return mapAgentRow(rows[0]);
  }

  if (cleanEmail) {
    const [rows] = await pool.execute(
      `SELECT a.email,
              a.agent_ext AS extension,
              COALESCE(s.is_online, 0) AS is_online,
              s.socket_id,
              s.last_seen
       FROM agent a
       LEFT JOIN agent_socket_sessions s
         ON s.email = LOWER(TRIM(a.email))
        AND s.agent_ext = TRIM(a.agent_ext)
       WHERE LOWER(TRIM(a.email)) = :email
       LIMIT 1`,
      { email: cleanEmail }
    );
    if (rows[0]) return mapAgentRow(rows[0]);
  }

  if (cleanExtension) {
    const [rows] = await pool.execute(
      `SELECT a.email,
              a.agent_ext AS extension,
              COALESCE(s.is_online, 0) AS is_online,
              s.socket_id,
              s.last_seen
       FROM agent a
       LEFT JOIN agent_socket_sessions s
         ON s.email = LOWER(TRIM(a.email))
        AND s.agent_ext = TRIM(a.agent_ext)
       WHERE TRIM(a.agent_ext) = :extension
       LIMIT 1`,
      { extension: cleanExtension }
    );
    if (rows[0]) return mapAgentRow(rows[0]);
  }

  // Zoho form data seen so far has callowner as a display name, but the
  // confirmed DialerWave match keys are email and agent_ext. Keep this unused
  // until we know the exact name column in the DialerWave agent table.
  void cleanAgentName;

  return null;
}

async function findAgentSessionByEmail(email) {
  await ensureSessionTable();

  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;

  const [rows] = await pool.execute(
    `SELECT s.email,
            s.agent_ext AS extension,
            s.is_online,
            s.socket_id,
            s.last_seen
     FROM agent_socket_sessions s
     WHERE s.email = :email
     ORDER BY s.is_online DESC, s.last_seen DESC
     LIMIT 1`,
    { email: cleanEmail }
  );

  return rows[0] ? mapAgentRow(rows[0]) : null;
}

async function authenticateAgent({ email, extension }) {
  await ensureSessionTable();

  const cleanEmail = normalizeEmail(email);
  const cleanExtension = normalizeExtension(extension);

  if (!cleanEmail || !cleanExtension) {
    return null;
  }

  const [rows] = await pool.execute(
    `SELECT email, agent_ext AS extension
     FROM agent
     WHERE LOWER(TRIM(email)) = :email
       AND TRIM(agent_ext) = :extension
     LIMIT 1`,
    {
      email: cleanEmail,
      extension: cleanExtension
    }
  );

  return rows[0] ? mapAgentRow(rows[0]) : null;
}

async function markAgentOnline(agentId, socketId) {
  await ensureSessionTable();
  const { email, extension } = splitAgentId(agentId);

  await pool.execute(
    `INSERT INTO agent_socket_sessions (email, agent_ext, socket_id, is_online, last_seen)
     VALUES (:email, :extension, :socket_id, 1, UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE
       socket_id = VALUES(socket_id),
       is_online = 1,
       last_seen = UTC_TIMESTAMP()`,
    { email, extension, socket_id: socketId }
  );
}

async function markSocketOffline(socketId) {
  await ensureSessionTable();

  await pool.execute(
    `UPDATE agent_socket_sessions
     SET is_online = 0, socket_id = NULL, last_seen = UTC_TIMESTAMP()
     WHERE socket_id = :socket_id`,
    { socket_id: socketId }
  );
}

function mapAgentRow(row) {
  const email = normalizeEmail(row.email);
  const extension = normalizeExtension(row.extension);

  return {
    id: makeAgentId(email, extension),
    agent_name: email,
    email,
    extension,
    is_online: Boolean(row.is_online),
    socket_id: row.socket_id || null,
    last_seen: row.last_seen || null
  };
}

function makeAgentId(email, extension) {
  return `${email}|${extension}`;
}

function splitAgentId(agentId) {
  const [email, extension] = String(agentId || "").split("|");
  return {
    email: normalizeEmail(email),
    extension: normalizeExtension(extension)
  };
}

module.exports = {
  authenticateAgent,
  findAgentSessionByEmail,
  findAgentForWebhook,
  listAgents,
  markAgentOnline,
  markSocketOffline
};
