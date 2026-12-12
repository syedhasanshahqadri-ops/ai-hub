# AI HUB

A multilingual AI assistant built by **Syed Hasan Shah**. It is a static web app (HTML, CSS, JavaScript, installable as a PWA) plus a small Cloudflare Worker that keeps the API key private.

- Text and files: Google Gemini, called only from the Worker
- Images: Cloudflare Workers AI (FLUX)
- Accounts and sync: Cloudflare KV
- Languages: English, Urdu, Roman Urdu and Hindi, detected automatically from each message

## Features

- Streaming chat with Markdown, tables, syntax-highlighted code, copy, regenerate, edit and stop
- Five assistant modes (General, Tutor, Coder, Writer, Translator) and automatic task detection, so a plain prompt such as "draw a cat" or "fix this code" works without choosing a mode
- Image generation from a normal prompt or the image option, with style choice and download
- File attachments: PDF, DOCX, XLSX, PPTX, TXT, CSV and images, with size and type checks; long documents are trimmed to the passages that best match the question
- Website requests return real files (index.html, style.css, script.js) with per-file download and a ZIP button; requests for code only return normal code blocks
- Chat management: new, rename, pin, search, delete, clear, export, import
- Optional accounts: sign up and sign in with email and password, change password, and sync chats and settings across devices. The app also works without an account
- Dark and light themes, accent colors, text size, reduced-motion support
- Voice input and speech output where the browser supports them
- Service worker with network-first updates and offline fallback

## Project structure

```
index.html  styles.css  app.js  features.js  markdown.js  files.js
i18n.js  orb.js  config.js  sw.js  manifest.webmanifest
icon.svg  icon-192.png  icon-512.png  og-image.jpg
worker/     index.js  wrangler.toml  test.mjs  .dev.vars.example
```

`features.js` contains accounts, sync and the ZIP download. `worker/index.js` is the whole backend.

## Backend setup (Cloudflare Worker)

1. Create a free API key in Google AI Studio (https://aistudio.google.com/apikey).
2. In Cloudflare, create or open a Worker named `ai-hub-api` and paste the contents of `worker/index.js`.
3. Under Settings, Variables and Secrets, add:

| Name | Type | Value |
|---|---|---|
| `GEMINI_API_KEY` | Secret | your key |
| `ALLOWED_ORIGINS` | Text | every site that uses the app, comma separated, no trailing slash |
| `GEMINI_MODEL` | Text | `gemini-3.5-flash-lite` recommended on the free tier |
| `MAX_TOKENS` | Text | `16000` |
| `TITLE_MODEL`, `ENABLE_SEARCH`, `IMAGE_MODEL` | Text | optional |

Example `ALLOWED_ORIGINS`:
`https://your-name.github.io,https://your-app.workers.dev`

4. Under Bindings, add:
   - Workers AI, variable name `AI` (images)
   - KV namespace, variable name `DATA` (accounts and sync; create a namespace such as `ai-hub-data` first)
5. Deploy, then open `https://YOUR-WORKER.workers.dev/health`. It should return `"ok":true`.

If you deploy with Wrangler instead, run `npx wrangler secret put GEMINI_API_KEY` and add the `DATA` KV binding to `wrangler.toml`.

### Endpoints

| Route | Purpose |
|---|---|
| `GET /health` | Status. Never exposes secrets |
| `POST /chat` | Streaming (SSE) or JSON replies |
| `POST /title` | Short chat titles |
| `POST /image` | Image generation |
| `POST /auth` | Sign up, sign in, change password |
| `POST /sync` | Read or write the signed-in user's chats |

## Frontend setup

1. Put your Worker address in `config.js` (`apiBase`).
2. Host the files anywhere static: GitHub Pages, Cloudflare Workers static assets, Netlify.
3. Add the site's address to `ALLOWED_ORIGINS`, otherwise the browser gets a "not allowed" error.
4. For link previews, `index.html` contains Open Graph and Twitter tags. The image address in them must be an absolute URL of a file you host (`og-image.jpg`, 1200 x 630). Update it if your domain changes. Messaging apps cache previews, so add `?v=2` to a link to refresh it.

## Free tier limits

The free Gemini tier has per-minute and per-day request limits that Google can change. When a limit or a busy error occurs, the Worker retries and falls back to a second model. If you still hit limits, wait for the reset (daily limits reset at midnight Pacific time) or enable billing in Google AI Studio. Google may use free-tier content to improve its products, so do not upload private documents on the free tier.

Web search is off by default because Google Search grounding needs a paid tier. Set `ENABLE_SEARCH` to `true` only if your key supports it.

## Security

- The API key lives only in a Worker secret. It is never in the frontend
- Origin allow-list, per-IP rate limit, request size limit, sanitized error messages
- Passwords are stretched in the browser (PBKDF2, 200,000 rounds) and stored salted and hashed. There is no password reset, so keep your password safe
- Changing a password signs out all other devices
- Markdown is rendered safely to prevent XSS
- The origin check is not authentication: non-browser clients can fake it. Set usage alerts in Google AI Studio

## Known limits

- Synced data is chat text and settings only. Attachments and generated images stay on the device where they were made
- Chats are stored in the browser until you sign in
- KV is eventually consistent, so a change can take up to about a minute to reach another device

## Testing

Automated Worker tests (mocked Gemini and KV):

```
cd worker
node test.mjs
```

Manual checklist after deploying:

1. `/health` returns `"ok":true`, and the Settings test button shows Connected
2. Send a message, stop it, regenerate it, edit it
3. Attach a PDF, DOCX, XLSX, PPTX, CSV and an image, then ask a follow-up
4. Type "draw a lighthouse at night" with no mode selected, and confirm an image is created
5. Ask for a three-file website and confirm separate files and the ZIP button appear
6. Sign up, sign in on a second device, confirm chats sync, then change the password
7. Switch theme, accent and language; check Urdu right-to-left text
8. Repeat on phone, tablet and desktop in Chrome, Firefox, Edge and Safari

## Credits

Built with care by Syed Hasan Shah.
