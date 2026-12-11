import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "../models/User.js";
import { logActivity } from "../utils/activity.js";
const registerSchema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(254), password: z.string().min(10).max(128), phone: z.string().trim().max(30).optional(), address: z.string().trim().max(300).optional() });
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(128) });
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone || "", address: user.address || "" });
export async function register(req, res, next) {
  try {
    const input = registerSchema.parse(req.body); const email = input.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "An account with this email already exists." } });
    const user = await User.create({ ...input, email, passwordHash: await bcrypt.hash(input.password, 12), role: "RESIDENT" });
    req.session.user = publicUser(user); await logActivity(req, "USER_REGISTERED", "User", user.id);
    return res.status(201).json({ user: req.session.user });
  } catch (error) { if (error.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message || "Invalid input." } }); next(error); }
}
export async function login(req, res, next) {
  try {
    const input = loginSchema.parse(req.body); const user = await User.findOne({ email: input.email.toLowerCase(), active: true }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
    req.session.regenerate(async error => {
      if (error) return next(error);
      req.session.user = publicUser(user);
      req.session.save(async saveError => {
        if (saveError) return next(saveError);
        await logActivity(req, "USER_LOGIN", "User", user.id);
        return res.json({ user: req.session.user });
      });
    });
  } catch (error) { if (error.name === "ZodError") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message || "Invalid input." } }); next(error); }
}
export async function me(req, res) { return res.json({ user: req.session.user || null }); }
export async function logout(req, res, next) {
  const userId = req.session?.user?.id;
  req.session.destroy(async error => { if (error) return next(error); res.clearCookie(process.env.SESSION_NAME || "bignay.sid"); if (userId) await logActivity({ ...req, session: { user: { id: userId } } }, "USER_LOGOUT", "User", userId); return res.status(204).end(); });
}
