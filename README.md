# AI HUB

Static web app (GitHub Pages) plus a Cloudflare Worker in `worker/`. Claude handles text, files and web search; Workers AI (FLUX) makes images.

## Deploy the backend
1. Create an API key at https://console.anthropic.com (usage is billed).
2. `cd worker`
3. `npx wrangler login`
4. `npx wrangler secret put ANTHROPIC_API_KEY`
5. `npx wrangler deploy`

Then put the Worker URL in `config.js` (or Settings > Backend) and push the site to GitHub Pages.

## Settings (`worker/wrangler.toml`)
`ALLOWED_ORIGINS` (comma separated, no trailing slash or path), `CLAUDE_MODEL`, `TITLE_MODEL`, `ENABLE_SEARCH`, `MAX_TOKENS`, optional `IMAGE_MODEL`. Web search must be enabled for your API account and is billed per search.

## Local run
Copy `worker/.dev.vars.example` to `worker/.dev.vars`, add your key, run `npx wrangler dev`, serve the site with `python3 -m http.server 8000`, and set the backend to `http://localhost:8787`.

## Security
The key stays in a Worker secret. The origin check and rate limit reduce abuse but are not authentication (non-browser clients can fake the origin), so set a spend limit in the Anthropic console.

## Testing
Automated: `cd worker && node test.mjs` (mocked Claude API).
Manual, after deploying: health shows Connected; stream, stop, regenerate and edit a reply; attach PDF, DOCX, XLSX, PPTX, CSV and an image, then ask a follow-up; generate an image; search for today's news; switch themes and languages; repeat on a phone, Chrome, Firefox, Edge and Safari.
