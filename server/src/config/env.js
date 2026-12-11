import dotenv from "dotenv";
dotenv.config({ path: process.env.ENV_FILE || ".env" });
const required = ["SESSION_SECRET", "MONGODB_URI"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
if (process.env.SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
export const env = {
  nodeEnv: process.env.NODE_ENV || "development", port: Number(process.env.PORT || 3000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:4200", mongoUri: process.env.MONGODB_URI,
  sessionSecret: process.env.SESSION_SECRET, sessionName: process.env.SESSION_NAME || "bignay.sid",
  cookieSecure: process.env.COOKIE_SECURE === "true", cookieSameSite: process.env.COOKIE_SAME_SITE || "lax"
};
