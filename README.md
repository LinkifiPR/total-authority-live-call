# Total Authority Live Call

Sales-call audit review app for walking through uploaded PDF reports while
capturing client-facing notes, bullets, and freehand annotations.

## What It Does

- Upload and render a PDF audit report in a scrollable left-side viewer.
- Capture client-facing notes, bullet points, highlights, and freehand drawing
  in a right-side workspace.
- Export the notes workspace as a downloadable PDF that includes written notes,
  bullets, drawings, and selected colours.
- Run entirely in the browser with no login, database, backend, or paid API.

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

## Decisions

- Vite, React, and TypeScript keep the app static and Netlify-friendly.
- `pdfjs-dist` renders uploaded PDFs locally in the browser.
- `html2canvas` and `jspdf` export the visible notes surface to PDF.
- Export and PDF libraries are lazy-loaded so the initial sales-call interface
  stays responsive.
- Proof artifacts are kept in `proof/` for handoff and review.
