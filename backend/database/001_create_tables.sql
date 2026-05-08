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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS zoho_user_email_cache (
  call_owner_id VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (call_owner_id),
  KEY idx_zoho_user_email_cache_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS webhook_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  zoho_call_id VARCHAR(255) NOT NULL,
  agent_email VARCHAR(255) NULL,
  extension VARCHAR(64) NULL,
  call_log_url TEXT NOT NULL,
  delivery_status ENUM('received', 'dispatching', 'sent', 'agent_offline', 'no_agent', 'ignored', 'failed') NOT NULL DEFAULT 'received',
  error_message TEXT NULL,
  socket_event_id VARCHAR(64) NULL,
  received_payload_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  acknowledged_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY idx_webhook_logs_zoho_call_id (zoho_call_id),
  KEY idx_webhook_logs_status (delivery_status),
  KEY idx_webhook_logs_socket_event_id (socket_event_id),
  KEY idx_webhook_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
