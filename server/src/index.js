import express from "express";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";
import mongoSanitize from "express-mongo-sanitize";
import { rateLimit } from "express-rate-limit";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { csrfToken, requireCsrf } from "./middleware/csrf.js";
import authRoutes from "./routes/auth.routes.js";
import incidentRoutes from "./routes/incidents.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import responderRoutes from "./routes/responders.routes.js";
import announcementRoutes from "./routes/announcements.routes.js";
const app = express();
app.disable("x-powered-by"); app.set("trust proxy", 1);
app.use(helmet()); app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: "1mb" })); app.use(mongoSanitize());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));
app.use(session({ name: env.sessionName, secret: env.sessionSecret, resave: false, saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: env.mongoUri, collectionName: "sessions", ttl: 60 * 60 * 8 }),
  cookie: { httpOnly: true, secure: env.cookieSecure, sameSite: env.cookieSameSite, maxAge: 8 * 60 * 60 * 1000 }
}));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "bignay-alert-api" }));
app.get("/api/csrf", csrfToken);
app.use("/api", requireCsrf);
app.use("/api/auth", authRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/responders", responderRoutes);
app.use("/api/announcements", announcementRoutes);
app.use((req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found." } }));
app.use((err, _req, res, _next) => { console.error(err); res.status(err.status || 500).json({ error: { code: "INTERNAL_ERROR", message: env.nodeEnv === "production" ? "An unexpected error occurred." : err.message } }); });
await connectDatabase();
app.listen(env.port, () => console.log(`Bignay Alert API listening on port ${env.port}`));
