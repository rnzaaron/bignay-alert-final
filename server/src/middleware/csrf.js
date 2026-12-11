import { randomBytes, timingSafeEqual } from "node:crypto";
const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
export function csrfToken(req, res) {
  if (!req.session.csrfToken) req.session.csrfToken = randomBytes(32).toString("hex");
  return res.json({ csrfToken: req.session.csrfToken });
}
export function requireCsrf(req, res, next) {
  if (safeMethods.has(req.method)) return next();
  const origin = req.get("origin");
  if (origin && origin !== process.env.CLIENT_ORIGIN && origin !== "http://localhost:4200") {
    return res.status(403).json({ error: { code: "CSRF_ORIGIN", message: "Request origin is not allowed." } });
  }
  const expected = req.session?.csrfToken;
  const supplied = req.get("x-csrf-token");
  if (!expected || !supplied) return res.status(403).json({ error: { code: "CSRF_MISSING", message: "Refresh the page and try again." } });
  const a = Buffer.from(expected); const b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return res.status(403).json({ error: { code: "CSRF_INVALID", message: "Invalid request token." } });
  return next();
}
