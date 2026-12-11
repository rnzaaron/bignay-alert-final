import mongoose from "mongoose";
const schema = new mongoose.Schema({ author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, title: { type: String, required: true, maxlength: 180 }, body: { type: String, required: true, maxlength: 5000 }, audience: { type: String, enum: ["ALL", "RESIDENTS", "RESPONDERS"], default: "ALL" }, active: { type: Boolean, default: true, index: true }, expiresAt: { type: Date, default: null } }, { timestamps: true, versionKey: false });
schema.index({ active: 1, createdAt: -1 });
export default mongoose.model("Announcement", schema);
