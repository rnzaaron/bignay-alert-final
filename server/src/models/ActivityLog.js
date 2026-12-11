import mongoose from "mongoose";
const schema = new mongoose.Schema({ actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, action: { type: String, required: true, maxlength: 100 }, entityType: { type: String, maxlength: 80 }, entityId: { type: String, maxlength: 80 }, details: { type: mongoose.Schema.Types.Mixed, default: {} }, ipAddress: { type: String, maxlength: 80 } }, { timestamps: true, versionKey: false });
export default mongoose.model("ActivityLog", schema);
