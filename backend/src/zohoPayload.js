const { normalizeEmail, normalizeExtension } = require("./security");

function pickFirst(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

function parseZohoPayload(payload) {
  const data = payload?.data?.[0] || payload?.data || payload || {};
  const owner = data.Owner || data.owner || data.Call_Owner || data.call_owner || {};
  const agent = data.Agent || data.agent || data.User || data.user || {};

  const zoho_call_id = String(
    pickFirst(data.callid, data.callId, data.id, data.ID, data.call_log_id, data.callLogId, data.zoho_call_id, payload?.id) || ""
  ).trim();

  const agent_name = String(
    pickFirst(
      data.callowner,
      data.callOwner,
      data.agent_name,
      data.agentName,
      data.owner_name,
      owner.name,
      owner.Name,
      agent.name,
      agent.Name,
      payload?.callowner
    ) || ""
  ).trim();

  const agent_email = normalizeEmail(
    pickFirst(
      data.agent_email,
      data.agentEmail,
      data.email,
      data.Email,
      owner.email,
      owner.Email,
      agent.email,
      agent.Email,
      payload?.agent_email,
      process.env.ZOHO_TEST_AGENT_EMAIL
    )
  );

  const call_owner_id = String(
    pickFirst(
      data.callownerid,
      data.callOwnerId,
      data.call_owner_id,
      data.Call_Owner_ID,
      owner.id,
      owner.ID,
      agent.id,
      agent.ID,
      payload?.callownerid
    ) || ""
  ).trim();

  const extension = normalizeExtension(
    pickFirst(
      data.extension,
      data.Extension,
      data.agent_ext,
      data.agentExt,
      data.agent_extension,
      data.agentExtension,
      data.Dialled_Extension,
      agent.extension,
      agent.Extension,
      payload?.extension
    )
  );

  const call_type = String(
    pickFirst(data.calltype, data.callType, data.Call_Type, data.call_type, payload?.calltype) || ""
  ).trim();

  const call_result = String(
    pickFirst(data.callresult, data.callResult, data.Call_Result, data.call_result, payload?.callresult) || ""
  ).trim();

  const call_log_url = String(
    pickFirst(
      data.call_log_url,
      data.callLogUrl,
      data.call_log_url__s,
      data.URL,
      data.url,
      payload?.call_log_url,
      payload?.callLogUrl
    ) || (zoho_call_id ? buildZohoCallUrl(zoho_call_id) : "")
  ).trim();

  if (!zoho_call_id || !call_log_url) {
    const error = new Error("Zoho payload must include a call log ID and call log URL");
    error.statusCode = 400;
    throw error;
  }

  if (!agent_email && !extension && !agent_name && !call_owner_id) {
    const error = new Error("Zoho payload must include agent email, extension, or call owner name");
    error.statusCode = 400;
    throw error;
  }

  try {
    new URL(call_log_url);
  } catch {
    const error = new Error("call_log_url must be an absolute URL");
    error.statusCode = 400;
    throw error;
  }

  return {
    zoho_call_id,
    call_owner_id,
    agent_email,
    extension,
    agent_name,
    call_type,
    call_result,
    call_log_url
  };
}

function buildZohoCallUrl(zoho_call_id) {
  const orgId = process.env.ZOHO_CRM_ORG_ID || "org704354958";
  return `https://crm.zoho.com/crm/${orgId}/tab/Calls/${encodeURIComponent(zoho_call_id)}`;
}

module.exports = { parseZohoPayload };
