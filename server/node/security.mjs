import {isIP} from 'node:net';

export const isLoopback = address => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);

export function clientAddress(request, trustProxy = false) {
  const remote = request.socket.remoteAddress || 'unknown';
  const forwarded = request.headers['x-ticketsignal-client-ip'];
  // Caddy must overwrite this header with its socket peer, never append to it.
  if (trustProxy && isLoopback(remote) && typeof forwarded === 'string' && isIP(forwarded)) {
    return forwarded;
  }
  return remote;
}

export function createRateLimiter({readLimit = 180, writeLimit = 30, windowMs = 60000, maxClients = 10000} = {}) {
  const clients = new Map();
  return (address, method, now = Date.now()) => {
    let entry = clients.get(address);
    if (!entry || entry.expires <= now) {
      if (clients.size >= maxClients) {
        for (const [key, value] of clients) if (value.expires <= now) clients.delete(key);
        if (!clients.has(address) && clients.size >= maxClients) return {allowed: false, retryAfter: 60};
      }
      entry = {read: 0, write: 0, expires: now + windowMs};
      clients.set(address, entry);
    }
    const kind = ['GET', 'HEAD'].includes(method) ? 'read' : 'write';
    const allowed = ++entry[kind] <= (kind === 'read' ? readLimit : writeLimit);
    return {allowed, retryAfter: Math.max(1, Math.ceil((entry.expires - now) / 1000))};
  };
}

export function securityHeaders(response) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Content-Security-Policy', [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com", "img-src 'self' https: data:",
    "connect-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '));
}
