import { useMemo } from "react";
import { encodeCode128B } from "./barcode.js";
import abesLogo from "./assets/abes-logo.png";

function formatDateDisplay(value) {
  const str = String(value || "").trim();
  if (!str) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : str;
}

export default function IdCardPreview({ form, photo }) {
  const barcode = useMemo(() => encodeCode128B(form.rollNo || "2025M01410132"), [form.rollNo]);
  const quiet = 6;
  const viewWidth = barcode.totalModules + quiet * 2;

  const displayName = (form.name || "STUDENT NAME").trim().toUpperCase();
  const displayCourse = (form.course || "COURSE").trim().toUpperCase();

  const rows = [
    ["ADMISSION NO.", form.rollNo.trim() || "—"],
    ["DOB", formatDateDisplay(form.dob)],
    ["BLOOD GROUP", (form.bloodGroup || "").trim().toUpperCase() || "—"],
    ["HOSTEL", form.hostel || "No"],
    ["VALID TILL", formatDateDisplay(form.validTill)]
  ];

  return (
    <div className="mx-auto w-full max-w-[300px] min-w-0 select-none rounded-2xl border border-[#e8d5d7] bg-[#fbf2f3] p-3 shadow-xl shadow-slate-300/60 sm:p-4">
      {/* Header */}
      <div className="flex items-start justify-center gap-2 pt-1 sm:gap-2.5">
        <img
          src={abesLogo}
          alt="ABES Engineering College logo"
          className="h-[54px] w-auto shrink-0 object-contain sm:h-[68px]"
        />

        <div className="text-left leading-none">
          <div className="text-[31px] font-extrabold tracking-wide text-[#a61c1c] sm:text-[38px]">ABES</div>
          <div className="-mt-0.5 text-[10.5px] font-medium text-[#a61c1c] sm:text-[12.5px]">Engineering College</div>
          <div className="mt-1 text-center text-[8px] font-bold text-[#8b1515] sm:text-[9px]">College Code 032</div>
        </div>
      </div>

      {/* Photo Frame */}
      <div className="mx-auto mt-2.5 flex h-[132px] w-[112px] items-center justify-center overflow-hidden border border-slate-800 bg-[#dc2626] sm:h-[152px] sm:w-[130px]">
        {photo ? (
          <img
            src={photo}
            alt="Student ID preview"
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="flex flex-col items-center justify-center px-2 text-center text-white/90">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" />
            </svg>
            <span className="mt-1 text-[9.5px] font-semibold tracking-wide sm:text-[10px]">Upload Photo</span>
          </div>
        )}
      </div>

      {/* Name & Course */}
      <div className="mt-2.5 text-center">
        <div
          className={`truncate font-extrabold tracking-wide text-slate-900 ${
            displayName.length > 22
              ? "text-[11px] sm:text-[12px]"
              : displayName.length > 16
                ? "text-[13px] sm:text-[14px]"
                : "text-[14.5px] sm:text-[16px]"
          }`}
        >
          {displayName}
        </div>
        <div className="mt-0.5 text-[12px] font-bold text-slate-800 sm:text-[13px]">{displayCourse}</div>
      </div>

      {/* Divider */}
      <div className="mx-auto my-2 h-[2px] w-4/5 bg-slate-900" />

      {/* Details Table */}
      <div className="space-y-1 text-[9.5px] font-bold leading-snug text-slate-900 sm:text-[10.5px]">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[84px_8px_1fr] items-baseline sm:grid-cols-[96px_10px_1fr]">
            <span className="text-slate-800">{label}</span>
            <span className="text-center text-slate-800">:</span>
            <span className="truncate text-slate-950">{value}</span>
          </div>
        ))}
      </div>

      {/* Barcode */}
      <div className="mt-3 flex justify-center">
        <svg
          className="h-8 w-full max-w-[248px]"
          viewBox={`0 0 ${viewWidth} 32`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Barcode for ${form.rollNo || "student"}`}
        >
          {barcode.bars.map((bar, idx) => (
            <rect key={idx} x={bar.x + quiet} y={0} width={bar.w} height={32} fill="#0f172a" />
          ))}
        </svg>
      </div>

      {/* Registrar Signature */}
      <div className="mt-1.5 flex justify-end pr-1">
        <div className="flex flex-col items-center">
          <svg width="46" height="22" viewBox="0 0 40 20" aria-hidden="true">
            <path
              d="M2 10 C7 -2 10 19 13 6 C15 13 19 4 22 11 C25 7 29 9 36 7"
              fill="none"
              stroke="#1f2937"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path
              d="M11 11 C7 19 13 21 15 10 M18 14 L30 13"
              fill="none"
              stroke="#1f2937"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
          <span className="-mt-0.5 text-[9.5px] font-medium text-slate-800">Registrar</span>
        </div>
      </div>
    </div>
  );
}
