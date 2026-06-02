# Total Authority Live Call

Sales-call audit review app for walking through uploaded PDF reports while
capturing client-facing notes, bullets, highlights, and text colour.

## What It Does

- Upload and render a PDF audit report in a scrollable left-side viewer.
- Load upcoming Go High Level sales calls from a Netlify Function and pre-fill
  the client name, email, and call date.
- Capture client-facing notes, bullet points, highlights, and text colour in a
  right-side workspace.
- Export the notes workspace as a downloadable PDF that includes written notes,
  bullets, selected colours, and the chosen client context.

## Local Development

```bash
npm install
npm run dev
```

## Verification

```bash
npm run test
npm run build
```

For browser proof generation, start the dev server first and then run:

```bash
npm run verify:browser
```

The browser verifier uses `APP_URL` when provided and defaults to
`http://127.0.0.1:5173/`.

## Netlify

- Branch to deploy: `main`
- Build command: `npm run build`
- Publish directory: `dist`

Set these environment variables in Netlify before using the booked-call
selector:

- `GHL_API_TOKEN`: Go High Level / LeadConnector private integration token.
- `GHL_LOCATION_ID`: sub-account location ID.
- `GHL_CALENDAR_ID_1`, `GHL_CALENDAR_ID_2`, `GHL_CALENDAR_ID_3`: calendar
  IDs to read booked calls from.

The function also supports the older single `GHL_CALENDAR_ID`, `GHL_USER_ID`,
or `GHL_GROUP_ID` fallback if none of the numbered calendar IDs are present.
The optional `GHL_API_VERSION` defaults to `2023-02-21`.

The HighLevel Private Integration needs these scopes:

- `calendars/events.readonly`
- `contacts.readonly` so the app can fetch the contact email when calendar
  events only return `contactId`.

## Decisions

- Vite, React, and TypeScript keep the app static and Netlify-friendly.
- Netlify Functions keep the HighLevel token server-side and return only the
  booked-call details the browser needs.
- `pdfjs-dist` renders uploaded PDFs locally in the browser.
- `html2canvas` and `jspdf` export the visible notes surface to PDF.
- Export and PDF libraries are lazy-loaded so the initial sales-call interface
  stays responsive.
- Proof artifacts are kept in `proof/` for handoff and review.
