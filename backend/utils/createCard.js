import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import { encodeCode128B } from "./barcode.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_PATH = path.join(__dirname, "../assets/abes-logo.png");
const LOGO_BUFFER = fs.existsSync(LOGO_PATH) ? fs.readFileSync(LOGO_PATH) : null;

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const DATA_URL_REGEX = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/;

function isValidImageSignature(buffer, mimeSubtype) {
  if (mimeSubtype === "jpeg") {
    return buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
  }
  if (mimeSubtype === "png") {
    return buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
  }
  return false;
}

export function parseAndValidatePhoto(dataUrl) {
  const cleaned = String(dataUrl || "").trim();
  const match = DATA_URL_REGEX.exec(cleaned);
  if (!match) {
    return {
      ok: false,
      error: "Invalid photo format. Please upload a JPG or PNG image."
    };
  }
  const subtype = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length === 0) {
    return { ok: false, error: "Uploaded photo appears to be empty." };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { ok: false, error: "Photo is too large. Please upload an image under 2 MB." };
  }
  if (!isValidImageSignature(buffer, subtype)) {
    return { ok: false, error: "Uploaded file is not a valid JPG or PNG image." };
  }
  return { ok: true, buffer, subtype, dataUrl: cleaned };
}

function drawShieldLogo(doc, x, y) {
  if (LOGO_BUFFER) {
    // Official ABES logo (179x242 aspect ratio -> 41x55.4) includes "Estd. 2000"
    doc.image(LOGO_BUFFER, x, y, { fit: [42, 57], align: "center", valign: "top" });
    return;
  }
  doc.fillColor("#9b1c1c").font("Helvetica-Bold").fontSize(10).text("ABES", x, y + 18, { width: 42, align: "center" });
}

function drawSignature(doc, x, y) {
  doc.save();
  doc.strokeColor("#1f2937").lineWidth(0.9).lineCap("round").lineJoin("round");
  // Stylized flowing signature
  doc.moveTo(x + 2, y + 9)
    .bezierCurveTo(x + 7, y - 3, x + 10, y + 18, x + 13, y + 5)
    .bezierCurveTo(x + 15, y + 12, x + 19, y + 3, x + 22, y + 10)
    .bezierCurveTo(x + 25, y + 6, x + 29, y + 8, x + 36, y + 6)
    .stroke();
  doc.moveTo(x + 11, y + 10)
    .bezierCurveTo(x + 7, y + 18, x + 13, y + 21, x + 15, y + 9)
    .stroke();
  doc.moveTo(x + 18, y + 13)
    .lineTo(x + 30, y + 12)
    .stroke();
  doc.restore();

  doc.fillColor("#1f2937")
    .font("Helvetica")
    .fontSize(7.5)
    .text("Registrar", x - 4, y + 18, { width: 48, align: "center" });
}

function drawBarcode(doc, value, x, y, width, height) {
  const { bars, totalModules } = encodeCode128B(value);
  const quietModules = 6;
  const moduleWidth = width / (totalModules + quietModules * 2);
  const startX = x + quietModules * moduleWidth;

  doc.save();
  doc.fillColor("#0f172a");
  for (const bar of bars) {
    doc.rect(startX + bar.x * moduleWidth, y, bar.w * moduleWidth, height).fill();
  }
  doc.restore();
}

export function createCardPdf(student) {
  return new Promise((resolve, reject) => {
    try {
      const photoCheck = parseAndValidatePhoto(student.photo);
      if (!photoCheck.ok) {
        return reject(new Error(photoCheck.error));
      }

      const W = 240;
      const H = 380;
      const doc = new PDFDocument({ size: [W, H], margin: 0 });
      const chunks = [];
      doc.on("data", chunk => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      // Card background (light warm blush-white matching reference card)
      doc.roundedRect(0, 0, W, H, 10).fill("#fbf2f3");
      doc.roundedRect(0.75, 0.75, W - 1.5, H - 1.5, 10)
        .lineWidth(1)
        .strokeColor("#e8d5d7")
        .stroke();

      // Header: Official ABES logo + College title
      drawShieldLogo(doc, 43, 14);

      doc.fillColor("#a61c1c")
        .font("Helvetica-Bold")
        .fontSize(31)
        .text("ABES", 88, 17, { width: 120, align: "left", characterSpacing: 0.5 });
      doc.fillColor("#a61c1c")
        .font("Helvetica")
        .fontSize(10.5)
        .text("Engineering College", 90, 48, { width: 120, align: "left" });
      doc.fillColor("#8b1515")
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text("College Code 032", 90, 62, { width: 110, align: "center" });

      // Photo Frame (centered portrait box)
      const photoW = 104;
      const photoH = 122;
      const photoX = (W - photoW) / 2;
      const photoY = 76;

      doc.save();
      doc.rect(photoX, photoY, photoW, photoH).fill("#dc2626");
      doc.rect(photoX, photoY, photoW, photoH).clip();
      doc.image(photoCheck.buffer, photoX, photoY, {
        cover: [photoW, photoH],
        align: "center",
        valign: "center"
      });
      doc.restore();

      doc.rect(photoX, photoY, photoW, photoH)
        .lineWidth(1)
        .strokeColor("#1e293b")
        .stroke();

      // Student Name (auto-sized if long)
      const upperName = String(student.name || "").trim().toUpperCase();
      const nameFontSize = upperName.length > 22 ? 9.5 : upperName.length > 16 ? 11 : 12.5;
      doc.fillColor("#111827")
        .font("Helvetica-Bold")
        .fontSize(nameFontSize)
        .text(upperName, 14, 205, { width: W - 28, align: "center", lineBreak: false });

      // Course
      const upperCourse = String(student.course || "").trim().toUpperCase();
      doc.fillColor("#1f2937")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(upperCourse, 14, 221, { width: W - 28, align: "center", lineBreak: false });

      // Horizontal Divider
      doc.moveTo(34, 237)
        .lineTo(W - 34, 237)
        .lineWidth(1.5)
        .strokeColor("#111827")
        .stroke();

      // Details table (aligned labels + colon + values)
      const rows = [
        ["ADMISSION NO.", student.rollNo || "—"],
        ["DOB", student.dob || "—"],
        ["BLOOD GROUP", student.bloodGroup || "—"],
        ["HOSTEL", student.hostel || "No"],
        ["VALID TILL", student.validTill || "—"]
      ];

      let rowY = 245;
      for (const [label, value] of rows) {
        doc.fillColor("#1f2937")
          .font("Helvetica-Bold")
          .fontSize(8)
          .text(label, 16, rowY, { width: 78, lineBreak: false });
        doc.text(":", 92, rowY, { width: 6, align: "center" });
        doc.fillColor("#111827")
          .font("Helvetica-Bold")
          .fontSize(8.2)
          .text(String(value).slice(0, 32), 100, rowY, { width: 126, lineBreak: false });
        rowY += 13.5;
      }

      // Real Code 128B barcode encoding rollNo
      drawBarcode(doc, student.rollNo, 20, 316, W - 40, 26);

      // Registrar signature bottom-right
      drawSignature(doc, 178, 346);

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
