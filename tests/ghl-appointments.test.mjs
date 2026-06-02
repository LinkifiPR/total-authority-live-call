import { afterEach, describe, expect, it, vi } from "vitest";
import { handler } from "../netlify/functions/ghl-appointments.mjs";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
});

describe("ghl-appointments function", () => {
  it("queries each configured calendar ID and returns sorted appointments", async () => {
    process.env.GHL_API_TOKEN = "Bearer header.payload.signature";
    process.env.GHL_LOCATION_ID = "loc_1";
    process.env.GHL_CALENDAR_ID_1 = "cal_1";
    process.env.GHL_CALENDAR_ID_2 = "cal_2";
    process.env.GHL_CALENDAR_ID_3 = "cal_3";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const calendarId = new URL(url).searchParams.get("calendarId");

        return {
          ok: true,
          json: async () => ({
            events: [
              {
                id: `evt_${calendarId}`,
                startTime:
                  calendarId === "cal_2"
                    ? "2026-06-04T10:00:00.000Z"
                    : "2026-06-05T10:00:00.000Z",
                contact: {
                  name: `Client ${calendarId}`,
                  emailAddress: `${calendarId}@example.com`
                }
              }
            ]
          })
        };
      })
    );

    const response = await handler({
      httpMethod: "GET",
      queryStringParameters: {
        start: "2026-06-01T00:00:00.000Z",
        end: "2026-06-10T00:00:00.000Z"
      }
    });
    const body = JSON.parse(response.body);
    const requestedCalendarIds = global.fetch.mock.calls.map(([url]) =>
      new URL(url).searchParams.get("calendarId")
    );
    const firstRequestUrl = new URL(global.fetch.mock.calls[0][0]);
    const firstRequestHeaders = global.fetch.mock.calls[0][1].headers;

    expect(response.statusCode).toBe(200);
    expect(requestedCalendarIds).toEqual(["cal_1", "cal_2", "cal_3"]);
    expect(firstRequestUrl.searchParams.get("startTime")).toBe("1780272000000");
    expect(firstRequestUrl.searchParams.get("endTime")).toBe("1781049600000");
    expect(firstRequestHeaders.Version).toBe("2023-02-21");
    expect(firstRequestHeaders.Authorization).toBe("Bearer header.payload.signature");
    expect(body.appointments.map((appointment) => appointment.id)).toEqual([
      "evt_cal_2",
      "evt_cal_1",
      "evt_cal_3"
    ]);
    expect(body.appointments[0].email).toBe("cal_2@example.com");
  });

  it("reports setup instructions when no numbered calendar IDs are configured", async () => {
    process.env.GHL_API_TOKEN = "header.payload.signature";
    process.env.GHL_LOCATION_ID = "loc_1";
    delete process.env.GHL_CALENDAR_ID;
    delete process.env.GHL_CALENDAR_ID_1;
    delete process.env.GHL_CALENDAR_ID_2;
    delete process.env.GHL_CALENDAR_ID_3;
    delete process.env.GHL_USER_ID;
    delete process.env.GHL_GROUP_ID;

    const response = await handler({
      httpMethod: "GET",
      queryStringParameters: {}
    });
    const body = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(body.configured).toBe(false);
    expect(body.message).toContain("GHL_CALENDAR_ID_1");
  });

  it("retries with raw token auth when bearer auth is rejected", async () => {
    process.env.GHL_API_TOKEN = "opaque-private-token";
    process.env.GHL_LOCATION_ID = "loc_1";
    process.env.GHL_CALENDAR_ID_1 = "cal_1";
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ message: "Invalid JWT" })
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            events: [
              {
                id: "evt_1",
                startTime: "2026-06-05T10:00:00.000Z",
                contact: { name: "Fallback Client" }
              }
            ]
          })
        })
    );

    const response = await handler({
      httpMethod: "GET",
      queryStringParameters: {}
    });
    const body = JSON.parse(response.body);
    const authorizations = global.fetch.mock.calls.map(([, options]) => options.headers.Authorization);

    expect(response.statusCode).toBe(200);
    expect(authorizations).toEqual(["Bearer opaque-private-token", "opaque-private-token"]);
    expect(body.appointments[0].clientName).toBe("Fallback Client");
  });

  it("fetches the linked contact when a calendar event omits the email", async () => {
    process.env.GHL_API_TOKEN = "header.payload.signature";
    process.env.GHL_LOCATION_ID = "loc_1";
    process.env.GHL_CALENDAR_ID_1 = "cal_1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const requestUrl = new URL(url);

        if (requestUrl.pathname.includes("/contacts/contact_1")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              contact: {
                id: "contact_1",
                email: "test@test.com"
              }
            })
          };
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            events: [
              {
                id: "evt_1",
                startTime: "2026-06-05T10:00:00.000Z",
                contactId: "contact_1",
                name: "TEST TEST"
              }
            ]
          })
        };
      })
    );

    const response = await handler({
      httpMethod: "GET",
      queryStringParameters: {}
    });
    const body = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(body.appointments[0]).toMatchObject({
      clientName: "TEST TEST",
      email: "test@test.com"
    });
  });
});
