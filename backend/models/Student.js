import mongoose from "mongoose";

const studentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  rollNo: { type: String, required: true, trim: true, maxlength: 40 },
  course: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true },
  dob: { type: String, default: "", trim: true, maxlength: 20 },
  bloodGroup: { type: String, default: "", trim: true, maxlength: 10 },
  hostel: { type: String, enum: ["Yes", "No"], default: "No" },
  validTill: { type: String, default: "", trim: true, maxlength: 20 },
  photo: { type: String, required: true },
  downloadTokenHash: { type: String, required: true, select: false }
}, { timestamps: true });

studentSchema.index({ rollNo: 1 }, { unique: true });

export default mongoose.model("Student", studentSchema);
