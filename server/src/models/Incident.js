import mongoose from "mongoose";
const incidentSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  assignedResponder: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  type: { type: String, enum: ["FIRE", "MEDICAL", "CRIME", "ROAD_ACCIDENT", "FLOOD", "OTHER"], required: true },
  description: { type: String, required: true, trim: true, maxlength: 3000 },
  location: { type: String, required: true, trim: true, maxlength: 500 },
  coordinates: { lat: { type: Number, min: -90, max: 90 }, lng: { type: Number, min: -180, max: 180 } },
  severity: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"], default: "MEDIUM", index: true },
  status: { type: String, enum: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "ASSIGNED", "ACCEPTED", "EN_ROUTE", "ARRIVED", "COMPLETED", "CANCELLED"], default: "SUBMITTED", index: true },
  cancellationReason: { type: String, maxlength: 500 }
}, { timestamps: true, versionKey: false });
incidentSchema.index({ status: 1, severity: -1, createdAt: -1 });
export default mongoose.model("Incident", incidentSchema);
