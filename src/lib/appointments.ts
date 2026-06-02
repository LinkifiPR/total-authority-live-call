export type Appointment = {
  id: string;
  title?: string;
  startTime: string;
  endTime?: string;
  contactId?: string;
  clientName?: string;
  email?: string;
};

type UnknownRecord = Record<string, unknown>;

export function normalizeAppointments(payload: unknown): Appointment[] {
  const records = getAppointmentRecords(payload);

  return records
    .map((record, index) => normalizeAppointment(record, index))
    .filter((appointment): appointment is Appointment => Boolean(appointment));
}

export function formatAppointmentOption(appointment: Appointment, timeZone = "Europe/London") {
  const startDate = new Date(appointment.startTime);
  const formattedDate = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone
  }).format(startDate);
  const clientLabel = appointment.clientName || appointment.email || appointment.title || "Booked call";

  return `${formattedDate} - ${clientLabel}`;
}

function getAppointmentRecords(payload: unknown) {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }

  if (!isRecord(payload)) {
    return [];
  }

  const candidates = [payload.events, payload.appointments, payload.data, payload.items];
  const list = candidates.find(Array.isArray);

  return Array.isArray(list) ? list.filter(isRecord) : [];
}

function normalizeAppointment(record: UnknownRecord, index: number): Appointment | null {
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
    id:
      firstString(record.id, record.appointmentId, record.eventId, record._id) ||
      `appointment-${index}`,
    title: firstString(record.title, record.calendarName, record.name),
    startTime,
    endTime: firstString(record.endTime, record.end, record.appointmentEndTime),
    contactId: firstString(contact.id, contact.contactId, record.contactId),
    clientName: firstString(
      contact.name,
      contact.fullName,
      record.contactName,
      record.clientName,
      record.name
    ),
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

function firstString(...values: unknown[]) {
  return values.find((value): value is string => typeof value === "string" && value.trim() !== "");
}

function findEmailValue(value: unknown): string | undefined {
  const visited = new Set<unknown>();

  function visit(current: unknown): string | undefined {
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

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
