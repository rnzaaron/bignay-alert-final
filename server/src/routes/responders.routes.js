import { Router } from "express";
import { createResponder, listResponders, updateAvailability, updateLocation, assignResponder } from "../controllers/responders.controller.js";
import { allowRoles, requireAuth } from "../middleware/auth.js";
const router = Router(); router.use(requireAuth); router.get("/", allowRoles("ADMIN"), listResponders); router.post("/", allowRoles("ADMIN"), createResponder); router.patch("/me/availability", allowRoles("RESPONDER"), updateAvailability); router.post("/me/location", allowRoles("RESPONDER"), updateLocation); router.post("/incidents/:id/assign", allowRoles("ADMIN"), assignResponder); export default router;
