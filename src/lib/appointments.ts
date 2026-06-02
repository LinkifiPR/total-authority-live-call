export type Appointment = {
  id: string;
  title?: string;
  startTime: string;
  endTime?: string;
  contactId?: string;
  clientName?: string;
  email?: string;
  phone?: string;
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
    email: firstString(contact.email, record.contactEmail, record.email),
    phone: firstString(contact.phone, record.contactPhone, record.phone)
  };
}

function firstString(...values: unknown[]) {
  return values.find((value): value is string => typeof value === "string" && value.trim() !== "");
}

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
