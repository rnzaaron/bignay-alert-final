export function requireAuth(req, res, next) {
  if (!req.session?.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Please sign in." } });
  return next();
}
export function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.session?.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Please sign in." } });
    if (!roles.includes(req.session.user.role)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." } });
    return next();
  };
}
