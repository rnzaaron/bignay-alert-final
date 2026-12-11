import {Router} from "express";
import {listAnnouncements,createAnnouncement} from "../controllers/announcements.controller.js";
import {allowRoles,requireAuth} from "../middleware/auth.js";
const router=Router();router.use(requireAuth);router.get("/",listAnnouncements);router.post("/",allowRoles("ADMIN"),createAnnouncement);export default router;
