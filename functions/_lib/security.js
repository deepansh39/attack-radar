// Security headers + response helpers shared by the API.
// The static frontend (public/_headers) carries the page-specific CSP;
// here we apply a strict JSON-appropriate header set to every API response.

export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload'
};

function withSecurityHeaders(headers) {
  const h = new Headers(headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return h;
}

export function jsonResponse(body, opts = {}) {
  const maxAge = opts.maxAge ?? 0;
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': `public, max-age=0, s-maxage=${maxAge}`
  });
  return new Response(JSON.stringify(body), { headers: withSecurityHeaders(headers) });
}

export function errorResponse(status, message) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  return new Response(JSON.stringify({ error: message }), { status, headers: withSecurityHeaders(headers) });
}

export function methodNotAllowed() {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Allow': 'GET, HEAD'
  });
  return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405, headers: withSecurityHeaders(headers) });
}

// HTML-escape for any API-derived string before it touches innerHTML.
// The GUI prefers textContent, but this is the safety net for the few
// places that build HTML (tooltips, templates).
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
}
