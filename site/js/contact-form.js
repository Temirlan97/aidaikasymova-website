/**
 * The "Write to Aidai" form: instant friendly validation, a quiet anti-bot
 * check, optional Cloudflare Turnstile, and a letter that flies to the Moon.
 */
import { validateContact, ERROR_TEXT, LIMITS } from './lib/contact-validation.js';
import { sendContact, FAILURE_TEXT } from './lib/contact-client.js';

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/**
 * @param {{ form: HTMLFormElement, sky: { burst: Function, shootingStar: Function },
 *           whisper: (text: string, ms?: number) => void, reduce: boolean }} deps
 */
export function initContactForm({ form, sky, whisper, reduce }) {
  if (!form) return;
  const fields = {
    name: form.elements.namedItem('name'),
    email: form.elements.namedItem('email'),
    message: form.elements.namedItem('message'),
  };
  const status = form.querySelector('#contactStatus');
  const counter = form.querySelector('#cMessage-count');
  const sendBtn = form.querySelector('#contactSend');
  const openedAt = performance.now();
  const touched = new Set();
  let turnstileId = null;

  /* ---------- optional Turnstile (only when a site key is configured) ---------- */
  const siteKey = form.dataset.turnstileSitekey?.trim();
  if (siteKey) {
    const box = form.querySelector('#turnstileBox');
    const script = document.createElement('script');
    script.src = TURNSTILE_SRC;
    script.async = true;
    script.onload = () => {
      turnstileId = window.turnstile?.render(box, { sitekey: siteKey, theme: 'dark' }) ?? null;
    };
    document.head.appendChild(script);
  }

  /* ---------- validation feedback ---------- */
  function showErrors(errors, only) {
    for (const [key, input] of Object.entries(fields)) {
      if (only && !only.has(key)) continue;
      const code = errors[key];
      input.setAttribute('aria-invalid', code ? 'true' : 'false');
      form.querySelector(`#${input.id}-err`).textContent = code ? ERROR_TEXT[key][code] : '';
    }
  }

  function focusFirstError(errors) {
    const first = Object.keys(fields).find((k) => errors[k]);
    if (first) fields[first].focus();
  }

  const readValues = () => ({
    name: fields.name.value,
    email: fields.email.value,
    message: fields.message.value,
  });

  // Validate a field once the visitor leaves it; after that, keep it live.
  for (const [key, input] of Object.entries(fields)) {
    input.addEventListener('blur', () => {
      if (!input.value.trim()) return; // don't scold an empty field just for being visited
      touched.add(key);
      showErrors(validateContact(readValues()).errors, touched);
    });
    input.addEventListener('input', () => {
      if (touched.has(key)) showErrors(validateContact(readValues()).errors, touched);
    });
  }

  const updateCount = () => {
    counter.textContent = `${fields.message.value.length} / ${LIMITS.message}`;
  };
  fields.message.addEventListener('input', updateCount);
  updateCount();

  /* ---------- the letter flies off ---------- */
  function flyLetter() {
    if (reduce) return;
    const from = sendBtn.getBoundingClientRect();
    const moon = document.getElementById('moon')?.getBoundingClientRect();
    const letter = document.createElement('span');
    letter.className = 'flying-letter';
    letter.textContent = '✉';
    letter.setAttribute('aria-hidden', 'true');
    const x = from.left + from.width / 2 - 14, y = from.top - 10;
    letter.style.left = `${x}px`;
    letter.style.top = `${y}px`;
    letter.style.setProperty('--dx', `${(moon ? moon.left + moon.width / 2 : innerWidth - 60) - x}px`);
    letter.style.setProperty('--dy', `${(moon ? moon.top + moon.height / 2 : 60) - y}px`);
    document.body.appendChild(letter);
    letter.addEventListener('animationend', () => letter.remove(), { once: true });
    sky.burst(from.left + from.width / 2, from.top + from.height / 2, 40, { up: true, w: from.width });
  }

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = `contact-status field-wide ${kind || ''}`.trim();
  }

  /* ---------- submit ---------- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.classList.contains('sending')) return;

    const values = readValues();
    const check = validateContact(values);
    Object.keys(fields).forEach((k) => touched.add(k));
    showErrors(check.errors);
    if (!check.ok) {
      focusFirstError(check.errors);
      setStatus('', '');
      return;
    }

    form.classList.add('sending');
    form.setAttribute('aria-busy', 'true');
    setStatus('Folding your letter…', '');

    const result = await sendContact({
      ...check.value,
      website: form.elements.namedItem('hp_field').value, // honeypot
      elapsedMs: Math.round(performance.now() - openedAt),
      turnstileToken: form.querySelector('[name="cf-turnstile-response"]')?.value || '',
    });

    form.classList.remove('sending');
    form.removeAttribute('aria-busy');

    if (result.status === 'sent') {
      flyLetter();
      form.reset();
      touched.clear();
      updateCount();
      showErrors({});
      setStatus('Your letter is on its way to Aidai. ✦ She’ll write back to the email you gave.', 'ok');
      whisper('A letter just flew past me. I think it’s for Aidai. ☾', 4600);
      if (!reduce) setTimeout(() => sky.shootingStar(), 700);
    } else if (result.status === 'invalid') {
      showErrors(result.fields);
      focusFirstError(result.fields);
      setStatus('Please check the highlighted fields.', 'err');
    } else {
      setStatus(FAILURE_TEXT[result.reason] || FAILURE_TEXT.server, 'err');
    }
    if (turnstileId !== null) window.turnstile?.reset(turnstileId);
  });
}
