/**
 * Cloudflare Worker entry point.
 *
 * Static files in ./site are served by Cloudflare before this code runs, so the
 * Worker only sees requests that match no file: the contact API and 404s.
 * The contact logic itself lives in functions/api/contact.js (shared with
 * Cloudflare Pages, which picks up the functions/ folder automatically).
 */
import { handleContact, onRequest } from '../functions/api/contact.js';

// Only the default export is allowed in a Worker module (named exports break deploy).
const CONTACT_PATH = '/api/contact';

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } } & Record<string, string>} env
   */
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === CONTACT_PATH || pathname === `${CONTACT_PATH}/`) {
      return request.method === 'POST' ? handleContact(request, env) : onRequest();
    }
    return env.ASSETS.fetch(request);
  },
};
