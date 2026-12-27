import nodemailer from "nodemailer";

let transporter;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
      }
    });
  }
  return transporter;
}

export function safeFileSlug(value) {
  return String(value || "card")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 40) || "card";
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendOtpEmail(to, otp) {
  const safeOtp = escapeHtml(otp);
  const info = await getTransporter().sendMail({
    from: `"Student ID Generator" <${process.env.EMAIL_USER}>`,
    to,
    subject: "Your student ID verification code",
    text: `Your verification code is ${otp}. It expires in 10 minutes. Do not share this code.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0f172a;">Email Verification Code</h2>
      <p style="margin:0 0 16px;color:#334155;font-size:14px;">Use this one-time code to verify your email for Student ID Card generation:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1d4ed8;background:#eff6ff;padding:14px 18px;border-radius:8px;text-align:center;">${safeOtp}</div>
      <p style="margin:16px 0 0;color:#64748b;font-size:12px;">This code expires in 10 minutes. Do not share it with anyone.</p>
    </div>`
  });
  console.log(`OTP email accepted by SMTP for ${to} (messageId=${info.messageId})`);
  return info;
}

export async function sendIdEmail(to, student, pdfBuffer, downloadUrl) {
  const filename = `student-id-${safeFileSlug(student.rollNo)}.pdf`;
  await getTransporter().sendMail({
    from: `"Student ID Generator" <${process.env.EMAIL_USER}>`,
    to,
    subject: "Your student ID card has been generated",
    text: `Hello ${student.name},\n\nYour student ID card was generated successfully. Your PDF ID card is attached. You can also download it using this private link:\n${downloadUrl}\n\nPlease keep this email safe.`,
    attachments: [{
      filename,
      content: pdfBuffer,
      contentType: "application/pdf"
    }]
  });
}
