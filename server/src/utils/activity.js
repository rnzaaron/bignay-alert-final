import ActivityLog from "../models/ActivityLog.js";
export async function logActivity(req, action, entityType = "", entityId = "", details = {}) {
  try { await ActivityLog.create({ actor: req.session?.user?.id || null, action, entityType, entityId: String(entityId || ""), details, ipAddress: req.ip }); }
  catch (error) { console.error("Activity log write failed:", error.message); }
}
