const HIGHLEVEL_EVENTS_URL = "https://services.leadconnectorhq.com/calendars/events";
const DEFAULT_VERSION = "2021-07-28";

export async function handler(event) {
  if (event.httpMethod !== "GET") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const config = getConfig();

  if (!config.token || !config.locationId || !config.calendarFilter.value) {
    return jsonResponse(200, {
      configured: false,
      appointments: [],
      message:
        "Set GHL_API_TOKEN, GHL_LOCATION_ID, and one of GHL_CALENDAR_ID, GHL_USER_ID, or GHL_GROUP_ID in Netlify."
    });
  }

  const now = new Date();
  const startTime = event.queryStringParameters?.start || now.toISOString();
  const endTime =
    event.queryStringParameters?.end ||
    new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const requestUrl = new URL(HIGHLEVEL_EVENTS_URL);
  requestUrl.searchParams.set("locationId", config.locationId);
  requestUrl.searchParams.set("startTime", startTime);
  requestUrl.searchParams.set("endTime", endTime);
  requestUrl.searchParams.set(config.calendarFilter.key, config.calendarFilter.value);

  try {
    const response = await fetch(requestUrl, {
      headers: {
        Authorization: `Bearer ${config.token}`,
        Version: config.version,
        "Location-Id": config.locationId
      }
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      return jsonResponse(response.status, {
        configured: true,
        appointments: [],
        error: getHighLevelError(payload) || "HighLevel calendar request failed."
      });
    }

    return jsonResponse(200, {
      configured: true,
      appointments: normalizeAppointments(payload)
    });
  } catch (error) {
    return jsonResponse(502, {
      configured: true,
      appointments: [],
      error: error instanceof Error ? error.message : "HighLevel calendar request failed."
    });
  }
}

function getConfig() {
  const calendarFilter =
    envFilter("calendarId", "GHL_CALENDAR_ID") ||
    envFilter("userId", "GHL_USER_ID") ||
    envFilter("groupId", "GHL_GROUP_ID") || { key: "calendarId", value: "" };

  return {
    token: process.env.GHL_API_TOKEN || "",
    locationId: process.env.GHL_LOCATION_ID || "",
    version: process.env.GHL_API_VERSION || DEFAULT_VERSION,
    calendarFilter
  };
}

function envFilter(key, envName) {
  const value = process.env[envName];
  return value ? { key, value } : null;
}

function normalizeAppointments(payload) {
  const records = getAppointmentRecords(payload);

  return records
    .map((record, index) => normalizeAppointment(record, index))
    .filter(Boolean);
}

function getAppointmentRecords(payload) {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }

  if (!isRecord(payload)) {
    return [];
  }

  const list = [payload.events, payload.appointments, payload.data, payload.items].find(Array.isArray);
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

function normalizeAppointment(record, index) {
  const contact = isRecord(record.contact) ? record.contact : {};
  const startTime = firstString(record.startTime, record.start, record.appointmentStartTime);

  if (!startTime) {
    return null;
  }

  return {
    id: firstString(record.id, record.appointmentId, record.eventId, record._id) || `appointment-${index}`,
    title: firstString(record.title, record.calendarName, record.name),
    startTime,
    endTime: firstString(record.endTime, record.end, record.appointmentEndTime),
    calendarId: firstString(record.calendarId, record.calendarID),
    contactId: firstString(contact.id, contact.contactId, record.contactId),
    clientName: firstString(contact.name, contact.fullName, record.contactName, record.clientName, record.name),
    email: firstString(contact.email, record.contactEmail, record.email),
    phone: firstString(contact.phone, record.contactPhone, record.phone)
  };
}

function getHighLevelError(payload) {
  if (!isRecord(payload)) {
    return "";
  }

  return firstString(payload.message, payload.error, payload.error_description);
}

function firstString(...values) {
  return values.find((value) => typeof value === "string" && value.trim() !== "");
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
}
