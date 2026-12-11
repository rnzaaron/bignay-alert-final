import { z } from "zod";
import Incident from "../models/Incident.js";
import { logActivity } from "../utils/activity.js";
import Notification from "../models/Notification.js";
import ResponderProfile from "../models/ResponderProfile.js";
const createSchema = z.object({ type: z.enum(["FIRE", "MEDICAL", "CRIME", "ROAD_ACCIDENT", "FLOOD", "OTHER"]), description: z.string().trim().min(5).max(3000), location: z.string().trim().min(3).max(500), severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(), coordinates: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional() });
const statusSchema = z.object({ status: z.enum(["UNDER_REVIEW", "VERIFIED", "ASSIGNED", "ACCEPTED", "EN_ROUTE", "ARRIVED", "COMPLETED", "CANCELLED"]), cancellationReason: z.string().trim().max(500).optional() });
export async function createIncident(req, res, next) {
  try { const data = createSchema.parse(req.body); const incident = await Incident.create({ ...data, reporter: req.session.user.id });
    await logActivity(req, "INCIDENT_SUBMITTED", "Incident", incident.id, { type: incident.type });
    const admins = await (await import("../models/User.js")).default.find({ role: "ADMIN", active: true }).select("_id");
    if (admins.length) await Notification.insertMany(admins.map(admin => ({ recipient: admin._id, title: "New incident report", message: `A ${incident.type.toLowerCase().replace("_", " ")} incident was reported.`, type: "INCIDENT", relatedIncident: incident.id })));
    return res.status(201).json({ incident }); }
  catch (error) { if (error.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message || "Invalid input." } }); next(error); }
}
export async function listIncidents(req, res, next) {
  try { const filter = req.session.user.role === "RESIDENT" ? { reporter: req.session.user.id } : req.session.user.role === "RESPONDER" ? { assignedResponder: req.session.user.id } : {};
    const incidents = await Incident.find(filter).sort({ createdAt: -1 }).limit(100).populate("reporter", "name email").populate("assignedResponder", "name phone"); return res.json({ incidents });
  } catch (error) { next(error); }
}
export async function getIncident(req, res, next) {
  try { const incident = await Incident.findById(req.params.id).populate("reporter", "name email").populate("assignedResponder", "name phone");
    if (!incident) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Incident not found." } });
    const role = req.session.user.role; const uid = req.session.user.id;
    if (role === "RESIDENT" && String(incident.reporter?._id) !== uid) return res.status(403).json({ error: { code: "FORBIDDEN", message: "You cannot view this incident." } });
    if (role === "RESPONDER" && String(incident.assignedResponder?._id) !== uid) return res.status(403).json({ error: { code: "FORBIDDEN", message: "This incident is not assigned to you." } });
    return res.json({ incident });
  } catch (error) { next(error); }
}
export async function updateStatus(req, res, next) {
  try { const data = statusSchema.parse(req.body); if (data.status === "CANCELLED" && !data.cancellationReason) return res.status(400).json({ error: { code: "REASON_REQUIRED", message: "A cancellation reason is required." } });
    const existing = await Incident.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Incident not found." } });
    if (req.session.user.role === "RESPONDER" && String(existing.assignedResponder || "") !== req.session.user.id) return res.status(403).json({ error: { code: "FORBIDDEN", message: "You can only update incidents assigned to you." } });
    const allowedResponderStatuses = ["ACCEPTED", "EN_ROUTE", "ARRIVED", "COMPLETED"];
    if (req.session.user.role === "RESPONDER" && !allowedResponderStatuses.includes(data.status)) return res.status(403).json({ error: { code: "INVALID_TRANSITION", message: "Responders cannot set that incident status." } });
    const incident = await Incident.findByIdAndUpdate(req.params.id, { $set: { status: data.status, ...(data.status === "CANCELLED" ? { cancellationReason: data.cancellationReason } : {}) } }, { new: true, runValidators: true });
    if (!incident) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Incident not found." } });
    await logActivity(req, "INCIDENT_STATUS_UPDATED", "Incident", incident.id, { status: data.status });
    await Notification.create({ recipient: incident.reporter, title: "Incident status updated", message: `Your incident status is now ${data.status.replace("_", " ").toLowerCase()}.`, type: "STATUS", relatedIncident: incident.id });
    if (data.status === "COMPLETED" && incident.assignedResponder) await ResponderProfile.findOneAndUpdate({ user: incident.assignedResponder }, { $set: { availability: "AVAILABLE" } });
    return res.json({ incident });
  } catch (error) { if (error.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message || "Invalid input." } }); next(error); }
}
