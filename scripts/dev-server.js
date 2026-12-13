#!/usr/bin/env node
/**
 * Local preview with a working contact form and no accounts needed.
 *
 *   npm start            → http://localhost:8788
 *
 * Serves ./site and runs the real /api/contact function. Instead of sending
 * email it prints the message that WOULD be sent, so nothing leaves your machine.
 * For a full Cloudflare-identical run with real email, use `npm run dev` (wrangler).
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleContact, onRequest } from '../functions/api/contact.js';

const ROOT = resolve(fileURLToPath(new URL('../site', import.meta.url)));
const PORT = Number(process.env.PORT) || 8788;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

/** Pretend email provider: logs instead of sending. */
async function fakeFetch(url, init) {
  if (String(url).includes('api.resend.com')) {
    const mail = JSON.parse(init.body);
    console.log('\n✉  [dry run] email that would be sent:');
    console.log(`   to:       ${mail.to.join(', ')}`);
    console.log(`   reply-to: ${mail.reply_to}`);
    console.log(`   subject:  ${mail.subject}`);
    console.log(`   ${mail.text.split('\n').join('\n   ')}\n`);
    return new Response(JSON.stringify({ id: 'dry-run' }), { status: 200 });
  }
  return fetch(url, init);
}

const DEV_ENV = {
  RESEND_API_KEY: 'dry-run',
  CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL || 'author@example.com',
};

/** Resolve a URL path inside ROOT, refusing anything that escapes it. */
export function safePath(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  const rel = normalize(decoded).replace(/^([/\\])+/, '');
  const full = resolve(ROOT, rel || 'index.html');
  return full === ROOT || full.startsWith(ROOT + sep) ? full : null;
}

async function serveStatic(req, res) {
  let file = safePath(req.url);
  if (!file) { res.writeHead(400).end('Bad path'); return; }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}

async function serveContact(req, res) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const response = req.method === 'POST'
    ? await handleContact(request, DEV_ENV, { fetch: fakeFetch })
    : onRequest(); // same 405 as production
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer((req, res) => {
    const handler = req.url.startsWith('/api/contact') ? serveContact : serveStatic;
    handler(req, res).catch((err) => {
      console.error('dev server error:', err.message);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  }).listen(PORT, '127.0.0.1', () => console.log(`✦ Tales of the Moon running at http://localhost:${PORT} (contact form in dry-run mode)`));
}
