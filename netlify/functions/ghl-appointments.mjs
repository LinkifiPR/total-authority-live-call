const HIGHLEVEL_EVENTS_URL = "https://services.leadconnectorhq.com/calendars/events";
const DEFAULT_VERSION = "2023-02-21";

export async function handler(event) {
  if (event.httpMethod !== "GET") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const config = getConfig();

  if (!config.token || !config.locationId || config.calendarFilters.length === 0) {
    return jsonResponse(200, {
      configured: false,
      appointments: [],
      message:
        "Set GHL_API_TOKEN, GHL_LOCATION_ID, and at least one GHL_CALENDAR_ID_1, GHL_CALENDAR_ID_2, or GHL_CALENDAR_ID_3 in Netlify."
    });
  }

  const now = new Date();
  const startTime = toHighLevelTimestamp(event.queryStringParameters?.start || now.toISOString());
  const endTime =
    toHighLevelTimestamp(
      event.queryStringParameters?.end ||
        new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
    );
  try {
    const results = await Promise.allSettled(
      config.calendarFilters.map((calendarFilter) =>
        fetchCalendarAppointments({ config, calendarFilter, startTime, endTime })
      )
    );
    const fulfilledResults = results.filter((result) => result.status === "fulfilled");
    const successfulAppointments = fulfilledResults.flatMap((result) => result.value);
    const failedResults = results.filter((result) => result.status === "rejected");

    if (fulfilledResults.length === 0 && failedResults.length > 0) {
      const firstError = failedResults[0].reason;

      return jsonResponse(502, {
        configured: true,
        appointments: [],
        error: firstError instanceof Error ? firstError.message : "HighLevel calendar request failed."
      });
    }

    return jsonResponse(200, {
      configured: true,
      appointments: dedupeAppointments(successfulAppointments).sort(sortByStartTime),
      failedCalendarCount: failedResults.length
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
  const calendarFilters = [
    envFilter("calendarId", "GHL_CALENDAR_ID_1"),
    envFilter("calendarId", "GHL_CALENDAR_ID_2"),
    envFilter("calendarId", "GHL_CALENDAR_ID_3")
  ].filter(Boolean);
  const fallbackFilter =
    envFilter("calendarId", "GHL_CALENDAR_ID") ||
    envFilter("userId", "GHL_USER_ID") ||
    envFilter("groupId", "GHL_GROUP_ID");

  return {
    token: normalizeBearerToken(process.env.GHL_API_TOKEN || ""),
    locationId: process.env.GHL_LOCATION_ID || "",
    version: process.env.GHL_API_VERSION || DEFAULT_VERSION,
    calendarFilters: calendarFilters.length > 0 ? calendarFilters : fallbackFilter ? [fallbackFilter] : []
  };
}

function envFilter(key, envName) {
  const value = process.env[envName];
  return value ? { key, value } : null;
}

function normalizeBearerToken(value) {
  return value.trim().replace(/^Bearer\s+/i, "");
}

async function fetchCalendarAppointments({ config, calendarFilter, startTime, endTime }) {
  const requestUrl = new URL(HIGHLEVEL_EVENTS_URL);
  requestUrl.searchParams.set("locationId", config.locationId);
  requestUrl.searchParams.set("startTime", startTime);
  requestUrl.searchParams.set("endTime", endTime);
  requestUrl.searchParams.set(calendarFilter.key, calendarFilter.value);

  const bearerResult = await fetchHighLevel(requestUrl, config, `Bearer ${config.token}`);

  if (bearerResult.response.ok) {
    return enrichAppointmentsWithContacts(normalizeAppointments(bearerResult.payload), config);
  }

  if (bearerResult.response.status === 401 && authErrorLooksRetryable(bearerResult.payload)) {
    const rawResult = await fetchHighLevel(requestUrl, config, config.token);

    if (rawResult.response.ok) {
      return enrichAppointmentsWithContacts(normalizeAppointments(rawResult.payload), config);
    }

    throwHighLevelError(rawResult.response, rawResult.payload);
  }

  throwHighLevelError(bearerResult.response, bearerResult.payload);
}

async function enrichAppointmentsWithContacts(appointments, config) {
  const contactIds = Array.from(
    new Set(
      appointments
        .filter((appointment) => !appointment.email && appointment.contactId)
        .map((appointment) => appointment.contactId)
    )
  );

  if (contactIds.length === 0) {
    return appointments;
  }

  const contactResults = await Promise.allSettled(
    contactIds.map(async (contactId) => [contactId, await fetchContact(contactId, config)])
  );
  const contactsById = new Map(
    contactResults
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value)
  );

  return appointments.map((appointment) => {
    if (appointment.email || !appointment.contactId) {
      return appointment;
    }

    const contact = contactsById.get(appointment.contactId);
    const email = contact ? firstString(contact.email, contact.emailAddress, contact.emailLowerCase) : "";

    return email ? { ...appointment, email } : appointment;
  });
}

async function fetchContact(contactId, config) {
  const requestUrl = new URL(`https://services.leadconnectorhq.com/contacts/${encodeURIComponent(contactId)}`);
  const bearerResult = await fetchHighLevel(requestUrl, config, `Bearer ${config.token}`);

  if (bearerResult.response.ok) {
    return normalizeContactPayload(bearerResult.payload);
  }

  if (bearerResult.response.status === 401 && authErrorLooksRetryable(bearerResult.payload)) {
    const rawResult = await fetchHighLevel(requestUrl, config, config.token);

    if (rawResult.response.ok) {
      return normalizeContactPayload(rawResult.payload);
    }
  }

  return null;
}

function normalizeContactPayload(payload) {
  if (!isRecord(payload)) {
    return {};
  }

  return isRecord(payload.contact) ? payload.contact : payload;
}

async function fetchHighLevel(requestUrl, config, authorization) {
  const response = await fetch(requestUrl, {
    headers: {
      Accept: "application/json",
      Authorization: authorization,
      Version: config.version,
      "Location-Id": config.locationId
    }
  });
  const payload = await response.json().catch(() => ({}));

  return { response, payload };
}

function authErrorLooksRetryable(payload) {
  return /invalid jwt|invalid token|unauthorized/i.test(getHighLevelError(payload));
}

function throwHighLevelError(response, payload) {
  throw new Error(
    getHighLevelError(payload) ||
      `HighLevel calendar request failed with status ${response.status}.`
  );
}

function dedupeAppointments(appointments) {
  return Array.from(new Map(appointments.map((appointment) => [appointment.id, appointment])).values());
}

function sortByStartTime(first, second) {
  return new Date(first.startTime).getTime() - new Date(second.startTime).getTime();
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
  const contactDetails = isRecord(record.contactDetails) ? record.contactDetails : {};
  const contactInfo = isRecord(record.contactInfo) ? record.contactInfo : {};
  const contactSnapshot = isRecord(record.contactSnapshot) ? record.contactSnapshot : {};
  const formData = isRecord(record.formData) ? record.formData : {};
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
    email: firstString(
      contact.email,
      contact.emailAddress,
      contact.email_address,
      contactDetails.email,
      contactDetails.emailAddress,
      contactInfo.email,
      contactInfo.emailAddress,
      contactSnapshot.email,
      contactSnapshot.emailAddress,
      formData.email,
      formData.emailAddress,
      record.contactEmail,
      record.email,
      record.emailAddress,
      record.email_address,
      findEmailValue(record)
    )
  };
}

function getHighLevelError(payload) {
  if (!isRecord(payload)) {
    return "";
  }

  const nestedError = isRecord(payload.error) ? firstString(payload.error.message) : "";
  const errors = Array.isArray(payload.errors) ? payload.errors.filter(isRecord) : [];
  const firstNestedErrors = errors
    .map((error) => firstString(error.message, error.error))
    .find(Boolean);

  return firstString(payload.message, payload.error, payload.error_description, nestedError, firstNestedErrors);
}

function firstString(...values) {
  return values.find((value) => typeof value === "string" && value.trim() !== "");
}

function findEmailValue(value) {
  const visited = new Set();

  function visit(current) {
    if (!isRecord(current) || visited.has(current)) {
      return undefined;
    }

    visited.add(current);

    for (const [key, fieldValue] of Object.entries(current)) {
      if (key.toLowerCase().includes("email") && typeof fieldValue === "string" && isEmail(fieldValue)) {
        return fieldValue;
      }
    }

    for (const fieldValue of Object.values(current)) {
      const nestedEmail = visit(fieldValue);

      if (nestedEmail) {
        return nestedEmail;
      }
    }

    return undefined;
  }

  return visit(value);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function toHighLevelTimestamp(value) {
  if (typeof value === "string" && /^\d+$/.test(value)) {
    return value;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return String(date.getTime());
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
