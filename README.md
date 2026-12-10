# AI HUB

Static web app (GitHub Pages) plus a Cloudflare Worker in `worker/`. Google Gemini handles text and files; Workers AI (FLUX) makes images.

## Deploy the backend
1. Create an API key at https://aistudio.google.com (free tier has limits, and Google may use free-tier content to improve its products).
2. `cd worker`
3. `npx wrangler login`
4. `npx wrangler secret put GEMINI_API_KEY`
5. `npx wrangler deploy`

Then put the Worker URL in `config.js` (or Settings > Backend) and push the site to GitHub Pages.

## Settings (`worker/wrangler.toml`)
`ALLOWED_ORIGINS` (comma separated, no trailing slash or path), `GEMINI_MODEL`, `TITLE_MODEL`, `ENABLE_SEARCH`, `MAX_TOKENS`, optional `IMAGE_MODEL`. Web search is off because Google Search grounding needs a paid tier; set `ENABLE_SEARCH` to `true` if yours has it.

## Local run
Copy `worker/.dev.vars.example` to `worker/.dev.vars`, add your key, run `npx wrangler dev`, serve the site with `python3 -m http.server 8000`, and set the backend to `http://localhost:8787`.

## Security
The key stays in a Worker secret. The origin check and rate limit reduce abuse but are not authentication (non-browser clients can fake the origin), so watch your usage in Google AI Studio.

## Testing
Automated: `cd worker && node test.mjs` (mocked Gemini API).
Manual, after deploying: health shows Connected; stream, stop, regenerate and edit a reply; attach PDF, DOCX, XLSX, PPTX, CSV and an image, then ask a follow-up; generate an image; search for today's news; switch themes and languages; repeat on a phone, Chrome, Firefox, Edge and Safari.
