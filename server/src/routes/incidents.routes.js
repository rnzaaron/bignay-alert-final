import { Router } from "express";
import { createIncident, listIncidents, getIncident, updateStatus } from "../controllers/incidents.controller.js";
import { allowRoles, requireAuth } from "../middleware/auth.js";
const router = Router();
router.use(requireAuth); router.get("/", listIncidents); router.post("/", allowRoles("RESIDENT"), createIncident); router.get("/:id", getIncident); router.patch("/:id/status", allowRoles("ADMIN", "RESPONDER"), updateStatus);
export default router;
