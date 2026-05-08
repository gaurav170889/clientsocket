const crypto = require("crypto");

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function normalizeExtension(extension) {
  return String(extension || "").trim();
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || ""), "utf8").digest("hex");
}

function redactPayload(value) {
  if (Array.isArray(value)) {
    return value.map(redactPayload);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (/token|secret|password|authorization/i.test(key)) {
          return [key, "[redacted]"];
        }
        return [key, redactPayload(item)];
      })
    );
  }

  return value;
}

module.exports = {
  hashToken,
  normalizeEmail,
  normalizeExtension,
  redactPayload
};
