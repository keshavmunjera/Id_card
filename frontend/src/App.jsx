import { useRef, useState } from "react";
import IdCardPreview from "./IdCardPreview.jsx";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

const initialForm = {
  name: "",
  rollNo: "",
  course: "",
  email: "",
  dob: "",
  bloodGroup: "",
  hostel: "No",
  validTill: ""
};

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const COURSES = ["MCA", "BCA", "MBA", "BBA", "B.Tech", "M.Tech", "B.Sc", "M.Sc", "B.Com", "M.Com", "BA", "MA", "Other"];
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB pre-compression limit

// Convert & center-crop uploaded image into a compact portrait JPEG (matches ID photo box ratio)
function processPhotoFile(file) {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return reject(new Error("Please select a JPG, PNG, or WebP image."));
    }
    if (file.size > MAX_RAW_FILE_BYTES) {
      return reject(new Error("Image is too large. Please choose a file under 8 MB."));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file. Please try another photo."));
      img.onload = () => {
        const targetW = 400;
        const targetH = 468; // matches PDF photo frame 104:122 aspect ratio
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");

        // Fill subtle red/white fallback in case of transparent PNG
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);

        // Center-crop ("cover") math
        const srcRatio = img.width / img.height;
        const dstRatio = targetW / targetH;
        let sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [form, setForm] = useState(initialForm);
  const [photo, setPhoto] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null); // { type: "success" | "error", text: string }
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  const emailTrimmed = form.email.trim();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed);

  const update = e => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    if (name === "email") {
      setVerified(false);
      setSent(false);
      setOtp("");
      setResult(null);
      setNotice(null);
    }
  };

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const processed = await processPhotoFile(file);
      setPhoto(processed);
      setPhotoName(file.name);
    } catch (err) {
      setPhoto("");
      setPhotoName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotice({ type: "error", text: err.message });
    }
  }

  function removePhoto() {
    setPhoto("");
    setPhotoName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function request(path, body) {
    const response = await fetch(`${API}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Something went wrong.");
    return data;
  }

  async function sendOtp() {
    if (!isValidEmail) {
      setNotice({ type: "error", text: "Please enter a valid email address first." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const data = await request("send-otp", { email: emailTrimmed });
      setSent(true);
      setVerified(false);
      setOtp("");
      setNotice({ type: "success", text: data.message });
    } catch (e) {
      setNotice({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    setNotice(null);
    try {
      const data = await request("verify-otp", { email: emailTrimmed, otp });
      setVerified(true);
      setNotice({ type: "success", text: data.message });
    } catch (e) {
      setNotice({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function generate(e) {
    e.preventDefault();
    if (!photo) {
      setNotice({ type: "error", text: "Please upload a student photo for the ID card." });
      return;
    }
    setBusy(true);
    setNotice(null);
    setResult(null);
    try {
      const data = await request("generate", { ...form, email: emailTrimmed, photo });
      setResult(data);
      // Backend invalidates the OTP session once the card is generated
      setVerified(false);
      setSent(false);
      setOtp("");
      setNotice({ type: "success", text: data.message });
    } catch (e) {
      setNotice({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  function resetAll() {
    setForm(initialForm);
    removePhoto();
    setOtp("");
    setSent(false);
    setVerified(false);
    setNotice(null);
    setResult(null);
  }

  const inputClass =
    "mt-1.5 block w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm";
  const canGenerate =
    verified &&
    isValidEmail &&
    form.name.trim() &&
    form.rollNo.trim() &&
    form.course.trim() &&
    Boolean(photo);

  return (
    <main className="min-h-screen overflow-x-hidden px-3 py-4 sm:px-4 sm:py-10">
      <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-xl shadow-slate-200/70 sm:rounded-3xl">
        <div className="grid grid-cols-1 md:grid-cols-[1.08fr_0.92fr]">
          {/* Left: Form */}
          <section className="min-w-0 p-4 sm:p-8 lg:p-10">
            <div className="mb-5 sm:mb-6">
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Student ID Generator</h1>
              <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
                Fill in your details and upload a passport-style photo to generate your ID card.
              </p>
            </div>

            <form onSubmit={generate} className="space-y-4">
              {/* Photo Upload */}
              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  Student Photo <span className="text-rose-600">*</span>
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <div className="flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {photo ? (
                      <img src={photo} alt="Selected student" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">Photo</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 basis-[140px]">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="block w-full text-xs text-slate-600 file:mr-2.5 file:cursor-pointer file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <p className="mt-1 truncate text-[11px] text-slate-500">
                      {photoName ? `Selected: ${photoName}` : "JPG, PNG, or WebP (auto-cropped)"}
                    </p>
                  </div>
                  {photo && (
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-center text-xs font-semibold text-rose-600 hover:bg-rose-50 sm:w-auto sm:border-0 sm:bg-transparent sm:px-2.5"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <label className="block min-w-0 text-sm font-semibold text-slate-700">
                Full Name <span className="text-rose-600">*</span>
                <input
                  className={inputClass}
                  name="name"
                  value={form.name}
                  onChange={update}
                  placeholder="e.g. Keshav Munjera"
                  maxLength={80}
                  required
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Admission / Roll No. <span className="text-rose-600">*</span>
                  <input
                    className={inputClass}
                    name="rollNo"
                    value={form.rollNo}
                    onChange={update}
                    placeholder="e.g. 2025M01410132"
                    maxLength={40}
                    required
                  />
                </label>

                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Course <span className="text-rose-600">*</span>
                  <select className={inputClass} name="course" value={form.course} onChange={update} required>
                    <option value="">Select Your Course</option>
                    {COURSES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Date of Birth
                  <input className={inputClass} type="date" name="dob" value={form.dob} onChange={update} />
                </label>

                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Blood Group
                  <select className={inputClass} name="bloodGroup" value={form.bloodGroup} onChange={update}>
                    <option value="">Select Blood Group</option>
                    {BLOOD_GROUPS.map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Hostel
                  <select className={inputClass} name="hostel" value={form.hostel} onChange={update}>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </label>

                <label className="block min-w-0 text-sm font-semibold text-slate-700">
                  Valid Till
                  <input className={inputClass} type="date" name="validTill" value={form.validTill} onChange={update} />
                </label>
              </div>

              <div className="min-w-0">
                <label className="block text-sm font-semibold text-slate-700">
                  Email Address <span className="text-rose-600">*</span>
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={update}
                    placeholder="Enter Your Email"
                    required
                  />
                  <button
                    type="button"
                    onClick={sendOtp}
                    disabled={busy || !isValidEmail || verified}
                    className="min-h-[42px] shrink-0 rounded-xl bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sent ? "Resend OTP" : "Send OTP"}
                  </button>
                </div>
                {sent && !verified && (
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                      value={otp}
                      onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit OTP"
                      inputMode="numeric"
                      maxLength={6}
                    />
                    <button
                      type="button"
                      onClick={verifyOtp}
                      disabled={busy || otp.length !== 6}
                      className="min-h-[42px] shrink-0 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Verify
                    </button>
                  </div>
                )}
                {verified && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-700">✓ Email address verified</p>
                )}
              </div>

              {notice && (
                <div
                  role="status"
                  className={`rounded-xl px-4 py-3 text-sm break-words ${
                    notice.type === "error"
                      ? "border border-rose-200 bg-rose-50 text-rose-800"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {notice.text}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !canGenerate}
                className="w-full rounded-xl bg-blue-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/20 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "Please wait..." : "Generate Student ID"}
              </button>
            </form>

            {result && (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
                <div className="font-bold text-emerald-900">Your ID is ready</div>
                <p className="mt-1 break-words text-sm text-emerald-800">
                  A PDF copy has also been sent to {result.student.email}.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <a
                    href={result.downloadUrl}
                    className="inline-flex flex-1 items-center justify-center rounded-xl bg-emerald-700 px-4 py-3 text-center text-sm font-bold text-white hover:bg-emerald-800"
                  >
                    Download Student ID (PDF)
                  </a>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="rounded-xl border border-emerald-300 bg-white px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100/60"
                  >
                    Create Another
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Right: Live ID Card Preview */}
          <aside className="flex min-w-0 flex-col items-center justify-center border-t border-slate-100 bg-gradient-to-br from-slate-50 via-rose-50/40 to-slate-100 p-4 sm:p-8 lg:p-10 md:border-l md:border-t-0">
            <div className="mb-3 text-center sm:mb-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 sm:text-sm">Live ID Card Preview</h2>
              <p className="mt-1 text-xs text-slate-500">Matches your generated PDF card</p>
            </div>
            <IdCardPreview form={form} photo={photo} />
          </aside>
        </div>
      </div>
    </main>
  );
}
