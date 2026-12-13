# Aidai Kasymova · author website

A magical night-sky website for Aidai Kasymova's books, starting with *Tales of the Moon*.
Plain HTML, CSS and JavaScript modules: no framework, no build step, no runtime dependencies.

- A living starry sky (one canvas, light enough for phones) with a Moon that waxes as you scroll
- Magic that follows the mouse or finger: stars wake up and join into constellations
- A constellation of the ten tales, a flippable book, wishes that become stars
- Prices shown for the visitor's own Amazon store, guessed on their device (no tracking)
- A "Write to Aidai" contact form that emails her through a small serverless function
- Respects `prefers-reduced-motion`; keyboard and screen-reader friendly

## Project layout

```
site/                      ← everything that is published
  index.html, styles.css, _headers (security headers), assets/
  js/main.js               page wiring
  js/sky.js                the canvas sky and particle magic
  js/contact-form.js       the contact form UI
  js/data/book.js          ✏️  prices, stores, tales: edit this when prices change
  js/lib/*.js              pure, unit-tested logic (store choice, moon, validation…)
functions/api/contact.js   the contact handler: POST /api/contact → email
src/worker.js              Cloudflare Worker entry: routes /api/contact, everything else is static
wrangler.jsonc             Cloudflare Workers config (serves ./site)
tests/                     node:test unit tests (100% coverage of logic + function)
scripts/                   local dev server, syntax checker
```

## Run it locally

Requires Node 22+.

```bash
npm start          # http://localhost:8788, contact form in dry-run mode (prints the email, sends nothing)
npm run verify     # syntax check + all tests with coverage
```

To run exactly as Cloudflare does (with real email), copy `.dev.vars.example` to `.dev.vars`,
fill it in, then run `npm run dev` (uses Wrangler and the Workers runtime).

## Updating prices

Open `site/js/data/book.js`. Real prices for every store are in KDP:
**Bookshelf → "…" next to each format → Edit pricing**. Use `null` for "see it on Amazon" and
`false` when a format isn't sold in that store. `npm test` checks the file is consistent.

## Deploying (Cloudflare Workers, free)

1. Push this repo to GitHub.
2. Cloudflare dashboard → **Workers & Pages → Create → Import a repository** → pick the repo.
   Leave the build command empty and keep the deploy command `npx wrangler deploy`.
   Everything else comes from `wrangler.jsonc` (static files from `site/`, API from `src/worker.js`).
   *(Cloudflare Pages also works: build output directory `site`; it picks up `functions/` itself.)*
3. **Email sending:** create a free account at [resend.com](https://resend.com) and an API key.
   Until a domain is verified in Resend, it can only deliver to the address the Resend account
   was created with, so sign up with the inbox that should receive the letters.
   Once the site's domain is verified in Resend, set `CONTACT_FROM_EMAIL`
   (e.g. `Website <hello@your-domain>`) for better deliverability.
4. Worker → **Settings → Variables and Secrets**, add:

   | Name | Type | Value |
   |---|---|---|
   | `RESEND_API_KEY` | Secret | the Resend API key |
   | `CONTACT_TO_EMAIL` | Secret | the inbox that receives messages |
   | `CONTACT_FROM_EMAIL` | Text | optional, verified sender |
   | `TURNSTILE_SECRET_KEY` | Secret | optional, see below |
   | `ALLOWED_ORIGINS` | Text | optional, extra origins, comma-separated |

   The recipient address is deliberately **not** in the code, so it never appears in this public repo.
5. **Custom domain:** Worker → **Settings → Domains & Routes → Add → Custom domain** (HTTPS is automatic).

### Optional: stronger spam protection

The form already has a hidden honeypot field and a too-fast-to-be-human check. For more,
create a free [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) widget,
put its **site key** (public) in `data-turnstile-sitekey` on `#contactForm` in `site/index.html`,
and its **secret key** in `TURNSTILE_SECRET_KEY`. You can also add a Cloudflare rate-limiting
rule for `/api/contact`.

## Privacy

- Store guessing uses the browser's time zone and language, on the device; nothing is sent.
- Placed stars and the chosen store are kept in the visitor's own `localStorage`.
- Contact messages are forwarded by email and not stored by the site. The function never logs names, emails or message text.

## Rights

The code in this repository is shared for reference. The book cover, illustrations and all book
text are © Aidai Kasymova and may not be reused without permission.
