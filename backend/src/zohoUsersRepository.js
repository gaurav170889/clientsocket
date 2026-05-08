const { pool } = require("./db");
const { normalizeEmail } = require("./security");

let cacheTableReady = false;

async function ensureZohoUserEmailCacheTable() {
  if (cacheTableReady) return;

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS zoho_user_email_cache (
      call_owner_id VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (call_owner_id),
      KEY idx_zoho_user_email_cache_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  cacheTableReady = true;
}

async function getCachedZohoUserEmail(callOwnerId) {
  await ensureZohoUserEmailCacheTable();

  const cleanCallOwnerId = normalizeCallOwnerId(callOwnerId);
  if (!cleanCallOwnerId) return "";

  const [rows] = await pool.execute(
    `SELECT email
     FROM zoho_user_email_cache
     WHERE call_owner_id = :call_owner_id
     LIMIT 1`,
    { call_owner_id: cleanCallOwnerId }
  );

  return normalizeEmail(rows[0]?.email);
}

async function saveZohoUserEmail(callOwnerId, email) {
  await ensureZohoUserEmailCacheTable();

  const cleanCallOwnerId = normalizeCallOwnerId(callOwnerId);
  const cleanEmail = normalizeEmail(email);
  if (!cleanCallOwnerId || !cleanEmail) return;

  await pool.execute(
    `INSERT INTO zoho_user_email_cache (call_owner_id, email)
     VALUES (:call_owner_id, :email)
     ON DUPLICATE KEY UPDATE
       email = VALUES(email)`,
    {
      call_owner_id: cleanCallOwnerId,
      email: cleanEmail
    }
  );
}

function normalizeCallOwnerId(callOwnerId) {
  return String(callOwnerId || "").trim();
}

module.exports = {
  getCachedZohoUserEmail,
  saveZohoUserEmail
};
