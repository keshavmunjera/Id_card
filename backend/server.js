import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import crypto from "crypto";
import dns from "dns";
import rateLimit from "express-rate-limit";
import Student from "./models/Student.js";
import { sendOtpEmail, sendIdEmail, safeFileSlug } from "./utils/mailer.js";
import { createCardPdf, parseAndValidatePhoto } from "./utils/createCard.js";

const app = express();
const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");

app.use(cors({ origin: clientUrl, methods: ["GET", "POST"] }));
app.use(express.json({ limit: "4mb" }));

// Handle malformed JSON or oversized payloads cleanly as JSON
app.use((err, _req, res, next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "Uploaded image is too large. Please use an image under 2 MB." });
  }
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid request payload." });
  }
  next(err);
});

const sendOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many OTP requests. Please try again after 15 minutes." }
});

const verifyOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts. Please try again later." }
});

const generateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many ID generation requests. Please try again later." }
});

// Demo OTP store. For multi-instance production deployments, use Redis.
const otpStore = new Map();
const OTP_TTL_MS = 10 * 60 * 1000;
const VERIFIED_TTL_MS = 20 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const emailKey = email => String(email).trim().toLowerCase();
const isValidEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hash = value => crypto.createHash("sha256").update(value).digest("hex");

function safeHashEqual(a, b) {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function formatDateDisplay(value) {
  const str = String(value || "").trim();
  if (!str) return "";
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return str.slice(0, 20);
}

// Periodically clear expired OTP records to avoid unbounded memory growth
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of otpStore.entries()) {
    if (record.expiresAt < now) otpStore.delete(key);
  }
}, 10 * 60 * 1000).unref();

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/send-otp", sendOtpLimiter, async (req, res) => {
  try {
    const email = emailKey(req.body.email || "");
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    const otp = String(crypto.randomInt(100000, 1000000));
    otpStore.set(email, {
      otpHash: hash(otp),
      expiresAt: Date.now() + OTP_TTL_MS,
      verified: false,
      attempts: 0
    });
    await sendOtpEmail(email, otp);
    res.json({ message: "Verification code sent. Please check your email." });
  } catch (error) {
    console.error("OTP email error:", error.message);
    res.status(500).json({ message: "Could not send the verification email. Check email configuration." });
  }
});

app.post("/api/verify-otp", verifyOtpLimiter, (req, res) => {
  const email = emailKey(req.body.email || "");
  const otp = String(req.body.otp || "").trim();
  if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ message: "Please enter a valid email and 6-digit verification code." });
  }
  const record = otpStore.get(email);
  if (!record || record.expiresAt < Date.now()) {
    if (record) otpStore.delete(email);
    return res.status(400).json({ message: "Invalid or expired verification code." });
  }
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    otpStore.delete(email);
    return res.status(429).json({ message: "Too many wrong attempts. Please request a new OTP." });
  }
  if (!safeHashEqual(record.otpHash, hash(otp))) {
    record.attempts += 1;
    return res.status(400).json({ message: "Invalid or expired verification code." });
  }
  record.verified = true;
  record.expiresAt = Date.now() + VERIFIED_TTL_MS;
  res.json({ message: "Email verified successfully." });
});

app.post("/api/generate", generateLimiter, async (req, res) => {
  let createdStudentId = null;
  try {
    const name = String(req.body.name || "").trim();
    const rollNo = String(req.body.rollNo || "").trim();
    const course = String(req.body.course || "").trim();
    const email = emailKey(req.body.email || "");
    const dob = formatDateDisplay(req.body.dob);
    const bloodGroup = String(req.body.bloodGroup || "").trim().toUpperCase().slice(0, 10);
    const hostel = req.body.hostel === "Yes" ? "Yes" : "No";
    const validTill = formatDateDisplay(req.body.validTill);
    const rawPhoto = String(req.body.photo || "");

    if (!name || !rollNo || !course || !email) {
      return res.status(400).json({ message: "Please complete all required student details." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    if (name.length > 80 || rollNo.length > 40 || course.length > 80) {
      return res.status(400).json({ message: "One or more fields are too long." });
    }
    if (!rawPhoto) {
      return res.status(400).json({ message: "Please upload a student photo for the ID card." });
    }

    const photoCheck = parseAndValidatePhoto(rawPhoto);
    if (!photoCheck.ok) {
      return res.status(400).json({ message: photoCheck.error });
    }

    const otpRecord = otpStore.get(email);
    if (!otpRecord?.verified || otpRecord.expiresAt < Date.now()) {
      return res.status(403).json({ message: "Please verify your email before generating the ID." });
    }

    const existing = await Student.findOne({ rollNo }).select("_id").lean();
    if (existing) {
      return res.status(409).json({ message: "This roll number has already been registered." });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const studentData = {
      name,
      rollNo,
      course,
      email,
      dob,
      bloodGroup,
      hostel,
      validTill,
      photo: photoCheck.dataUrl
    };

    // Build PDF first so invalid image/rendering errors never leave a dangling DB record
    const pdf = await createCardPdf(studentData);

    const student = await Student.create({
      ...studentData,
      downloadTokenHash: hash(token)
    });
    createdStudentId = student._id;

    // Point email download link directly to the backend API download route
    const apiBaseUrl = (process.env.SERVER_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
    const downloadUrl = `${apiBaseUrl}/api/download/${token}`;

    await sendIdEmail(email, student, pdf, downloadUrl);
    otpStore.delete(email);

    res.status(201).json({
      message: "Student ID generated and emailed successfully.",
      student: {
        name: student.name,
        rollNo: student.rollNo,
        course: student.course,
        email: student.email,
        dob: student.dob,
        bloodGroup: student.bloodGroup,
        hostel: student.hostel,
        validTill: student.validTill
      },
      downloadUrl
    });
  } catch (error) {
    if (createdStudentId) {
      await Student.deleteOne({ _id: createdStudentId }).catch(() => {});
    }
    if (error?.code === 11000) {
      return res.status(409).json({ message: "This roll number has already been registered." });
    }
    console.error("Generate ID error:", error.message);
    res.status(500).json({ message: "ID generation failed. Please try again." });
  }
});

app.get("/api/download/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "");
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return res.status(404).send("Download link not found.");
    }
    const student = await Student.findOne({ downloadTokenHash: hash(token) }).select("+downloadTokenHash");
    if (!student) {
      return res.status(404).send("Download link not found or expired.");
    }
    const pdf = await createCardPdf(student);
    const filename = `student-id-${safeFileSlug(student.rollNo)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(pdf);
  } catch (error) {
    console.error("Download error:", error.message);
    res.status(500).send("Could not prepare your ID card.");
  }
});

const port = process.env.PORT || 5000;
if (!process.env.MONGODB_URI || !process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
  console.error("Missing required environment variables. Check backend/.env");
  process.exit(1);
}
async function connectMongo() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
  } catch (error) {
    // Node.js on Windows can default c-ares DNS to 127.0.0.1, causing SRV lookup ECONNREFUSED.
    if (/querySrv\s+ECONNREFUSED/i.test(error?.message || "")) {
      console.warn("System SRV DNS lookup refused; retrying with public DNS (8.8.8.8, 1.1.1.1)...");
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      await mongoose.connect(process.env.MONGODB_URI);
      return;
    }
    throw error;
  }
}

connectMongo()
  .then(() => app.listen(port, () => console.log(`API running at http://localhost:${port}`)))
  .catch(error => { console.error("MongoDB connection failed:", error.message); process.exit(1); });
