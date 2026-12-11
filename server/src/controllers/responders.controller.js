import { z } from "zod";
import ResponderProfile from "../models/ResponderProfile.js";
import Incident from "../models/Incident.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import { logActivity } from "../utils/activity.js";
const availabilitySchema = z.object({ availability: z.enum(["AVAILABLE", "OFFLINE", "RESPONDING"]) });
const gpsSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export async function createResponder(req, res, next) {
  try {
    const input = z.object({ name: z.string().trim().min(2).max(120), email: z.string().email().max(254), password: z.string().min(10).max(128), phone: z.string().max(30).optional(), specialization: z.enum(["MEDICAL", "FIRE", "POLICE", "GENERAL"]).default("GENERAL"), assignedArea: z.string().max(160).optional() }).parse(req.body);
    const email = input.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "Email is already registered." } });
    const user = await User.create({ name: input.name, email, phone: input.phone, role: "RESPONDER", passwordHash: await bcrypt.hash(input.password, 12) });
    const profile = await ResponderProfile.create({ user: user.id, specialization: input.specialization, assignedArea: input.assignedArea || "", availability: "OFFLINE" });
    await logActivity(req, "RESPONDER_CREATED", "ResponderProfile", profile.id, { userId: user.id });
    return res.status(201).json({ responder: { id: user.id, name: user.name, email: user.email, role: user.role, profile } });
  } catch (e) { if (e.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: e.issues[0]?.message } }); next(e); }
}
\nexport async function listResponders(_req, res, next) { try { const profiles = await ResponderProfile.find().populate("user", "name email phone"); return res.json({ responders: profiles }); } catch (e) { next(e); } }
export async function updateAvailability(req, res, next) { try { const data = availabilitySchema.parse(req.body); const profile = await ResponderProfile.findOneAndUpdate({ user: req.session.user.id }, { $set: { availability: data.availability } }, { new: true, upsert: false }); if (!profile) return res.status(404).json({ error: { code: "PROFILE_NOT_FOUND", message: "Responder profile not found. Ask an administrator to set it up." } }); await logActivity(req, "RESPONDER_AVAILABILITY_UPDATED", "ResponderProfile", profile.id, { availability: data.availability }); return res.json({ profile }); } catch (e) { if (e.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: e.issues[0]?.message } }); next(e); } }
export async function updateLocation(req, res, next) { try { const data = gpsSchema.parse(req.body); const profile = await ResponderProfile.findOneAndUpdate({ user: req.session.user.id, availability: { $in: ["AVAILABLE", "ASSIGNED", "RESPONDING"] } }, { $set: { currentLocation: { ...data, updatedAt: new Date() } } }, { new: true }); if (!profile) return res.status(409).json({ error: { code: "NOT_ON_DUTY", message: "Set your availability before sharing location." } }); return res.json({ updatedAt: profile.currentLocation.updatedAt }); } catch (e) { if (e.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: e.issues[0]?.message } }); next(e); } }
export async function assignResponder(req, res, next) { try { const { responderId } = z.object({ responderId: z.string().min(1) }).parse(req.body); const profile = await ResponderProfile.findOne({ user: responderId, availability: "AVAILABLE" }); if (!profile) return res.status(409).json({ error: { code: "RESPONDER_UNAVAILABLE", message: "Responder is not available." } }); const incident = await Incident.findByIdAndUpdate(req.params.id, { $set: { assignedResponder: responderId, status: "ASSIGNED" } }, { new: true }); if (!incident) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Incident not found." } }); profile.availability = "ASSIGNED"; await profile.save(); await Notification.create({ recipient: responderId, title: "New incident assignment", message: `You have been assigned to incident ${incident.id}.`, type: "ASSIGNMENT", relatedIncident: incident.id }); await Notification.create({ recipient: incident.reporter, title: "Responder assigned", message: "A responder has been assigned to your incident.", type: "STATUS", relatedIncident: incident.id }); await logActivity(req, "RESPONDER_ASSIGNED", "Incident", incident.id, { responderId }); return res.json({ incident }); } catch (e) { if (e.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: e.issues[0]?.message } }); next(e); } }
