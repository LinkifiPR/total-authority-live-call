import { describe, expect, it } from "vitest";
import { formatAppointmentOption, normalizeAppointments } from "./appointments";

describe("appointment helpers", () => {
  it("normalizes HighLevel calendar events with nested contact details", () => {
    const appointments = normalizeAppointments({
      events: [
        {
          id: "evt_1",
          title: "Strategy Call",
          startTime: "2026-06-05T14:30:00.000Z",
          endTime: "2026-06-05T15:00:00.000Z",
          contact: {
            id: "ct_1",
            name: "Jane Smith",
            email: "jane@example.com",
            phone: "+447700900123"
          }
        }
      ]
    });

    expect(appointments).toEqual([
      {
        id: "evt_1",
        title: "Strategy Call",
        startTime: "2026-06-05T14:30:00.000Z",
        endTime: "2026-06-05T15:00:00.000Z",
        contactId: "ct_1",
        clientName: "Jane Smith",
        email: "jane@example.com",
        phone: "+447700900123"
      }
    ]);
  });

  it("falls back through common HighLevel field names", () => {
    const appointments = normalizeAppointments({
      data: [
        {
          appointmentId: "appt_2",
          calendarName: "Sales",
          start: "2026-06-06T09:00:00.000Z",
          contactName: "ACME Roofing",
          contactEmail: "owner@acme.example"
        }
      ]
    });

    expect(appointments[0]).toMatchObject({
      id: "appt_2",
      title: "Sales",
      startTime: "2026-06-06T09:00:00.000Z",
      clientName: "ACME Roofing",
      email: "owner@acme.example"
    });
  });

  it("formats a readable selector label", () => {
    expect(
      formatAppointmentOption(
        {
          id: "evt_1",
          startTime: "2026-06-05T14:30:00.000Z",
          clientName: "Jane Smith",
          email: "jane@example.com"
        },
        "Europe/London"
      )
    ).toBe("Fri 5 Jun, 15:30 - Jane Smith");
  });
});
