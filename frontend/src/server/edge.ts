export const BACKEND_URL = "http://127.0.0.1:4000";

export const FROM_BACKEND = ["/api/", "/auth/callback", "/media/"];

export function securityHeaders({
  development,
}: {
  development: boolean;
}): Record<string, string> {
  const policy = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", "https://image.tmdb.org"],
    "frame-src": [
      "https://www.youtube-nocookie.com",
      "https://www.youtube.com",
    ],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    ...(development ? {} : { "upgrade-insecure-requests": [] }),
  };

  return {
    "Content-Security-Policy": Object.entries(policy)
      .map(([key, values]) => [key, ...values].join(" "))
      .join("; "),
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-DNS-Prefetch-Control": "on",
    "X-Frame-Options": "DENY",
  };
}
