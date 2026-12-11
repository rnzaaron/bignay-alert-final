import mongoose from "mongoose";
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["RESIDENT", "RESPONDER", "ADMIN"], default: "RESIDENT", index: true },
  phone: { type: String, trim: true, maxlength: 30 }, address: { type: String, trim: true, maxlength: 300 },
  active: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });
export default mongoose.model("User", userSchema);
