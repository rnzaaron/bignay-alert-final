import mongoose from "mongoose";
const schema = new mongoose.Schema({ name: { type: String, required: true, maxlength: 120 }, description: { type: String, maxlength: 500 }, severity: { type: String, enum: ["INFO", "WARNING", "DANGER"], default: "WARNING" }, boundary: { type: { type: String, enum: ["Polygon"], default: "Polygon" }, coordinates: { type: [[[Number]]], required: true } }, active: { type: Boolean, default: true, index: true }, createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true } }, { timestamps: true, versionKey: false });
schema.index({ boundary: "2dsphere" });
export default mongoose.model("EmergencyZone", schema);
