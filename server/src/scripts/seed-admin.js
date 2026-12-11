import bcrypt from "bcryptjs";
import { connectDatabase } from "../config/database.js";
import User from "../models/User.js";
const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME = "Bignay Administrator" } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in .env before seeding.");
await connectDatabase();
const email = ADMIN_EMAIL.toLowerCase();
const existing = await User.findOne({ email });
if (existing) { console.log("Administrator already exists; no changes made."); process.exit(0); }
await User.create({ name: ADMIN_NAME, email, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: "ADMIN" });
console.log(`Administrator account created for ${email}.`);
process.exit(0);
