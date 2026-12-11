import mongoose from "mongoose";
const schema = new mongoose.Schema({ recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }, title: { type: String, required: true, maxlength: 160 }, message: { type: String, required: true, maxlength: 1000 }, type: { type: String, enum: ["INCIDENT", "ASSIGNMENT", "STATUS", "ANNOUNCEMENT", "SYSTEM"], default: "SYSTEM" }, relatedIncident: { type: mongoose.Schema.Types.ObjectId, ref: "Incident", default: null }, readAt: { type: Date, default: null } }, { timestamps: true, versionKey: false });
schema.index({ recipient: 1, createdAt: -1 });
export default mongoose.model("Notification", schema);
