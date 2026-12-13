
const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/+$/, '');

const apiPath = (path) => `${API_BASE}${path}`;

async function get(url) {
  const r = await fetch(apiPath(url));

  if (!r.ok) {
    let msg = 'Request failed';

    try {
      msg = (await r.json()).error || msg;
    } catch {
      // Ignore invalid JSON responses
    }

    throw new Error(msg);
  }

  return r.json();
}

const enc = encodeURIComponent;

export const searchCompanies = (q) =>
  get(`/api/search?q=${enc(q)}`);

export const getLongTerm = (s) =>
  get(`/api/longterm/${enc(s)}`);

export const getIntraday = (s) =>
  get(`/api/intraday/${enc(s)}`);

export const getFigures = (s) =>
  get(`/api/figures/${enc(s)}`);

export const pdfUrl = (mode, s) =>
  apiPath(`/api/${mode}/${enc(s)}/pdf`);