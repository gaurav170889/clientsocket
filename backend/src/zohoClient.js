const fs = require("fs/promises");
const path = require("path");
const { normalizeEmail } = require("./security");

const credentialDir = resolveCredentialDir(process.env.ZOHO_CREDENTIALS_DIR);
const accountsDomain = process.env.ZOHO_ACCOUNTS_DOMAIN || "https://accounts.zoho.com";
const apiDomain = process.env.ZOHO_API_DOMAIN || "https://www.zohoapis.com";
const apiVersion = process.env.ZOHO_CRM_API_VERSION || "v2.1";

async function getUserEmailById(userId) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return "";

  let accessToken = await readCredentialFile("zoho_access_token.txt");
  let response = await fetchUser(cleanUserId, accessToken);

  if (response.status === 401) {
    accessToken = await refreshAccessToken();
    response = await fetchUser(cleanUserId, accessToken);
  }

  const body = await parseJsonResponse(response);
  if (!response.ok) {
    const message = body?.message || body?.code || response.statusText;
    throw new Error(`Zoho user lookup failed for ${cleanUserId}: ${message}`);
  }

  return normalizeEmail(body?.users?.[0]?.email);
}

async function fetchUser(userId, accessToken) {
  return fetch(`${apiDomain}/crm/${apiVersion}/users/${encodeURIComponent(userId)}`, {
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`
    }
  });
}

async function refreshAccessToken() {
  const clientId = await readCredentialFile("clientid.txt");
  const clientSecret = await readCredentialFile("clientsecret.txt");
  const refreshToken = await readCredentialFile("zoho_refresh_token.txt");

  const form = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token"
  });

  const response = await fetch(`${accountsDomain}/oauth/v2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: form
  });
  const body = await parseJsonResponse(response);

  if (!response.ok || !body.access_token) {
    const message = body?.error_description || body?.error || response.statusText;
    throw new Error(`Zoho access token refresh failed: ${message}`);
  }

  await fs.writeFile(path.join(credentialDir, "zoho_access_token.txt"), `${body.access_token}\n`, "utf8");
  return body.access_token;
}

async function readCredentialFile(fileName) {
  const value = await fs.readFile(path.join(credentialDir, fileName), "utf8");
  return value.trim();
}

function resolveCredentialDir(configuredDir) {
  if (!configuredDir) return path.join(__dirname, "..", "zoho");
  return path.isAbsolute(configuredDir) ? configuredDir : path.join(__dirname, "..", configuredDir);
}

async function parseJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

module.exports = { getUserEmailById };
