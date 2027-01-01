"use client";
import { useEffect, useState } from "react";

const WALLPAPERS = [
  { id: "hayat", label: "Belajar Sepanjang Hayat" },
  { id: "vokasi", label: "Kemandirian & Keterampilan" },
  { id: "literasi", label: "Literasi & Digital" },
  { id: "harmoni", label: "Harmoni Kesetaraan" }
] as const;

function WallpaperHayat() {
  return (
    <svg viewBox="0 0 1440 900" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="h-bg" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e6f0fc" />
          <stop offset="48%" stopColor="#f3f7fd" />
          <stop offset="100%" stopColor="#d9e8fa" />
        </linearGradient>
        <radialGradient id="h-glow-a" cx="0.14" cy="0.18" r="0.45">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-glow-b" cx="0.88" cy="0.24" r="0.42">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-glow-c" cx="0.82" cy="0.72" r="0.36">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="h-ribbon-1" x1="0" y1="0" x2="1440" y2="600" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#05194d" stopOpacity="0.10" />
          <stop offset="50%" stopColor="#1a73e8" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="h-ribbon-2" x1="1440" y1="200" x2="0" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#005bbf" stopOpacity="0.12" />
          <stop offset="60%" stopColor="#60a5fa" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.10" />
        </linearGradient>
        <linearGradient id="h-desk" x1="0" y1="736" x2="0" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ecdbc1" />
          <stop offset="58%" stopColor="#dfcaa9" />
          <stop offset="100%" stopColor="#ccb089" />
        </linearGradient>
        <pattern id="h-dots" x="0" y="0" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="#005bbf" fillOpacity="0.08" />
        </pattern>
        <linearGradient id="h-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#eef5ff" stopOpacity="0.62" />
        </linearGradient>
      </defs>

      <rect width="1440" height="900" fill="url(#h-bg)" />
      <rect width="1440" height="900" fill="url(#h-glow-a)" />
      <rect width="1440" height="900" fill="url(#h-glow-b)" />
      <rect width="1440" height="900" fill="url(#h-glow-c)" />
      <rect width="1440" height="740" fill="url(#h-dots)" />

      {/* Architectural curved pavilion arches */}
      <g opacity="0.62">
        <path d="M56 742V250C56 145 141 60 246 60C351 60 436 145 436 250V742" fill="#ffffff" fillOpacity="0.32" stroke="#bfdbfe" strokeWidth="1.5" />
        <path d="M1004 742V250C1004 145 1089 60 1194 60C1299 60 1384 145 1384 250V742" fill="#ffffff" fillOpacity="0.32" stroke="#bfdbfe" strokeWidth="1.5" />
      </g>

      {/* Ascending ribbon waves symbolizing life-long learning */}
      <path d="M-20 510C220 390 420 570 720 450C1010 334 1210 470 1460 320V760H-20V510Z" fill="url(#h-ribbon-1)" />
      <path d="M-20 595C260 510 480 650 760 540C1050 426 1240 560 1460 460V760H-20V595Z" fill="url(#h-ribbon-2)" />

      {/* Subtle decorative rings */}
      <circle cx="246" cy="240" r="142" stroke="#93c5fd" strokeOpacity="0.4" strokeWidth="1.5" strokeDasharray="6 8" />
      <circle cx="1194" cy="220" r="158" stroke="#60a5fa" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Left Wing: Education Analytics + Paket A/B/C Steps */}
      <g transform="translate(86 240)">
        {/* Glass floating analytics card */}
        <rect x="0" y="0" width="256" height="162" rx="20" fill="url(#h-glass)" stroke="#ffffff" strokeWidth="2" />
        <rect x="22" y="22" width="84" height="9" rx="4.5" fill="#05194d" fillOpacity="0.82" />
        <rect x="22" y="39" width="54" height="6" rx="3" fill="#64748b" fillOpacity="0.45" />
        <circle cx="222" cy="30" r="12" fill="#dbeafe" />
        <path d="M217 30L221 34L228 26" stroke="#005bbf" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {/* Smooth bars */}
        <rect x="24" y="108" width="20" height="32" rx="6" fill="#bfdbfe" />
        <rect x="54" y="92" width="20" height="48" rx="6" fill="#93c5fd" />
        <rect x="84" y="74" width="20" height="66" rx="6" fill="#3b82f6" />
        <rect x="114" y="60" width="20" height="80" rx="6" fill="#005bbf" />
        {/* Mini donut */}
        <circle cx="192" cy="100" r="34" fill="#eff6ff" />
        <path d="M192 100L192 66A34 34 0 0 1 224 112Z" fill="#0542e9" />
        <path d="M192 100L224 112A34 34 0 0 1 168 124Z" fill="#fbbf24" />
        <circle cx="192" cy="100" r="16" fill="#ffffff" />

        {/* Ascending Paket A -> B -> C glass pills */}
        <g transform="translate(24 196)">
          <rect width="128" height="38" rx="19" fill="#ffffff" fillOpacity="0.92" stroke="#dbeafe" strokeWidth="1.5" />
          <circle cx="21" cy="19" r="11" fill="#05194d" />
          <text x="21" y="23" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" fontFamily="Inter, sans-serif">A</text>
          <text x="41" y="23" fill="#0f172a" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">Paket A</text>
        </g>
        <g transform="translate(74 246)">
          <rect width="128" height="38" rx="19" fill="#ffffff" fillOpacity="0.92" stroke="#dbeafe" strokeWidth="1.5" />
          <circle cx="21" cy="19" r="11" fill="#0542e9" />
          <text x="21" y="23" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" fontFamily="Inter, sans-serif">B</text>
          <text x="41" y="23" fill="#0f172a" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">Paket B</text>
        </g>
        <g transform="translate(124 296)">
          <rect width="128" height="38" rx="19" fill="#ffffff" fillOpacity="0.92" stroke="#fde68a" strokeWidth="1.5" />
          <circle cx="21" cy="19" r="11" fill="#f59e0b" />
          <text x="21" y="23" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" fontFamily="Inter, sans-serif">C</text>
          <text x="41" y="23" fill="#0f172a" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">Paket C</text>
        </g>
      </g>

      {/* Left desk plant silhouette */}
      <g transform="translate(74 632)" opacity="0.88">
        <path d="M22 104C22 68 8 44 0 32C22 36 32 58 34 104" fill="#3b82f6" fillOpacity="0.32" />
        <path d="M36 104C38 62 50 30 64 16C54 44 48 68 46 104" fill="#0f766e" fillOpacity="0.38" />
        <path d="M44 104C52 72 68 56 80 48C66 68 56 84 52 104" fill="#0ea5e9" fillOpacity="0.28" />
        <rect x="18" y="96" width="44" height="34" rx="8" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
      </g>

      {/* Right Wing: Open Diploma & Learning Progress */}
      <g transform="translate(1076 218)">
        {/* Floating achievement / rapor card */}
        <g transform="rotate(3 130 90)">
          <rect width="268" height="176" rx="20" fill="url(#h-glass)" stroke="#ffffff" strokeWidth="2" />
          <rect x="22" y="22" width="110" height="9" rx="4.5" fill="#0542e9" fillOpacity="0.88" />
          <rect x="22" y="42" width="224" height="10" rx="5" fill="#e2e8f0" />
          <rect x="22" y="42" width="184" height="10" rx="5" fill="#1a73e8" />
          <rect x="22" y="66" width="224" height="10" rx="5" fill="#e2e8f0" />
          <rect x="22" y="66" width="146" height="10" rx="5" fill="#38bdf8" />
          <rect x="22" y="90" width="224" height="10" rx="5" fill="#e2e8f0" />
          <rect x="22" y="90" width="204" height="10" rx="5" fill="#fbbf24" />
          {/* Seal / badge */}
          <circle cx="42" cy="136" r="18" fill="#fef3c7" />
          <path d="M35 136L40 141L49 131" stroke="#d97706" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="72" y="128" width="104" height="7" rx="3.5" fill="#0f172a" fillOpacity="0.32" />
          <rect x="72" y="141" width="66" height="5" rx="2.5" fill="#64748b" fillOpacity="0.38" />
        </g>

        {/* Stylized open book */}
        <g transform="translate(26 244) rotate(-5)">
          <rect x="0" y="18" width="220" height="132" rx="14" fill="#153b68" />
          <path d="M14 26C52 16 86 20 110 34V136C86 124 52 120 14 130V26Z" fill="#ffffff" />
          <path d="M206 26C168 16 134 20 110 34V136C134 124 168 120 206 130V26Z" fill="#f8fafc" />
          <line x1="110" y1="34" x2="110" y2="136" stroke="#cbd5e1" strokeWidth="2" />
          <rect x="30" y="48" width="58" height="6" rx="3" fill="#1a73e8" fillOpacity="0.7" />
          <rect x="30" y="64" width="64" height="4" rx="2" fill="#cbd5e1" />
          <rect x="30" y="76" width="56" height="4" rx="2" fill="#e2e8f0" />
          <rect x="30" y="96" width="62" height="20" rx="6" fill="#dbeafe" />
          <rect x="128" y="48" width="54" height="6" rx="3" fill="#f59e0b" fillOpacity="0.85" />
          <rect x="128" y="64" width="62" height="4" rx="2" fill="#cbd5e1" />
          <rect x="128" y="76" width="50" height="4" rx="2" fill="#e2e8f0" />
          <rect x="128" y="96" width="58" height="20" rx="6" fill="#fef3c7" />
        </g>
      </g>

      {/* Studio Desk */}
      <path d="M0 736C360 722 1080 722 1440 736V900H0V736Z" fill="url(#h-desk)" />
      <path d="M0 736C360 722 1080 722 1440 736" stroke="#fff7eb" strokeWidth="3" />
      <rect x="0" y="852" width="1440" height="48" fill="#c7a980" />
    </svg>
  );
}

function WallpaperVokasi() {
  return (
    <svg viewBox="0 0 1440 900" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="v-bg" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e5f7f4" />
          <stop offset="50%" stopColor="#f2fbf9" />
          <stop offset="100%" stopColor="#d7efe9" />
        </linearGradient>
        <radialGradient id="v-glow-a" cx="0.16" cy="0.22" r="0.46">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="v-glow-b" cx="0.86" cy="0.26" r="0.42">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.20" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="v-glow-c" cx="0.78" cy="0.72" r="0.35">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
        <pattern id="v-grid" x="0" y="0" width="44" height="44" patternUnits="userSpaceOnUse">
          <path d="M44 0H0V44" stroke="#0f766e" strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
      </defs>

      <rect width="1440" height="900" fill="url(#v-bg)" />
      <rect width="1440" height="900" fill="url(#v-glow-a)" />
      <rect width="1440" height="900" fill="url(#v-glow-b)" />
      <rect width="1440" height="900" fill="url(#v-glow-c)" />
      <rect width="1440" height="740" fill="url(#v-grid)" />

      {/* Organic curved background layers */}
      <path d="M-20 470C260 350 480 540 760 440C1030 344 1230 500 1460 380V900H-20V470Z" fill="#0f766e" fillOpacity="0.08" />
      <path d="M-20 570C280 480 520 630 820 520C1080 426 1270 550 1460 470V900H-20V570Z" fill="#14b8a6" fillOpacity="0.10" />

      {/* Botanical stylized arches */}
      <g opacity="0.52">
        <path d="M0 320C90 250 180 280 210 380C120 390 40 370 0 320Z" fill="#5eead4" />
        <path d="M1440 280C1340 210 1240 250 1210 360C1310 370 1390 340 1440 280Z" fill="#99f6e4" />
      </g>

      {/* Left Wing: Stacked Modules + Skill Progress Ring */}
      <g transform="translate(96 248)">
        {/* Progress ring card */}
        <rect width="234" height="176" rx="22" fill="#ffffff" fillOpacity="0.88" stroke="#ffffff" strokeWidth="2" />
        <circle cx="88" cy="88" r="52" stroke="#ccfbf1" strokeWidth="14" />
        <circle cx="88" cy="88" r="52" stroke="#0f766e" strokeWidth="14" strokeLinecap="round" strokeDasharray="244 82" transform="rotate(-90 88 88)" />
        <text x="88" y="94" textAnchor="middle" fill="#0f172a" fontSize="22" fontWeight="800" fontFamily="Inter, sans-serif">78%</text>
        <rect x="156" y="60" width="56" height="8" rx="4" fill="#0f766e" />
        <rect x="156" y="78" width="46" height="6" rx="3" fill="#94a3b8" fillOpacity="0.6" />
        <rect x="156" y="96" width="52" height="18" rx="9" fill="#fef3c7" />
        <text x="182" y="109" textAnchor="middle" fill="#b45309" fontSize="9.5" fontWeight="700" fontFamily="Inter, sans-serif">SKK</text>

        {/* Stacked colorful modules */}
        <g transform="translate(8 232)">
          <rect x="0" y="94" width="224" height="36" rx="9" fill="#0f766e" />
          <rect x="16" y="101" width="192" height="22" rx="5" fill="#ccfbf1" />
          <rect x="16" y="54" width="196" height="36" rx="9" fill="#153b68" />
          <rect x="32" y="61" width="164" height="22" rx="5" fill="#dbeafe" />
          <rect x="32" y="14" width="168" height="36" rx="9" fill="#f59e0b" />
          <rect x="48" y="21" width="136" height="22" rx="5" fill="#fef3c7" />
        </g>
      </g>

      {/* Right Wing: Keterampilan & Pemberdayaan Cards */}
      <g transform="translate(1078 242)">
        <g transform="rotate(-3 130 90)">
          <rect width="258" height="164" rx="22" fill="#ffffff" fillOpacity="0.9" stroke="#ffffff" strokeWidth="2" />
          <rect x="22" y="22" width="102" height="9" rx="4.5" fill="#0f766e" />
          <rect x="22" y="42" width="150" height="5" rx="2.5" fill="#cbd5e1" />
          {/* 3 skill chips */}
          <rect x="22" y="68" width="66" height="68" rx="14" fill="#ccfbf1" />
          <rect x="96" y="68" width="66" height="68" rx="14" fill="#dbeafe" />
          <rect x="170" y="68" width="66" height="68" rx="14" fill="#fef3c7" />
          <circle cx="55" cy="94" r="11" fill="#0f766e" />
          <circle cx="129" cy="94" r="11" fill="#1a73e8" />
          <circle cx="203" cy="94" r="11" fill="#d97706" />
          <rect x="37" y="116" width="36" height="5" rx="2.5" fill="#0f766e" fillOpacity="0.55" />
          <rect x="111" y="116" width="36" height="5" rx="2.5" fill="#1a73e8" fillOpacity="0.55" />
          <rect x="185" y="116" width="36" height="5" rx="2.5" fill="#d97706" fillOpacity="0.55" />
        </g>

        {/* Minimal tablet card */}
        <g transform="translate(26 226) rotate(4)">
          <rect width="214" height="148" rx="18" fill="#134e4a" />
          <rect x="12" y="12" width="190" height="124" rx="10" fill="#f0fdfa" />
          <path d="M28 102L68 78L108 90L148 54L184 44" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="184" cy="44" r="6" fill="#fbbf24" stroke="#0f766e" strokeWidth="2.5" />
          <rect x="28" y="28" width="64" height="7" rx="3.5" fill="#0f766e" fillOpacity="0.7" />
        </g>
      </g>

      <path d="M0 738C360 724 1080 724 1440 738V900H0V738Z" fill="#e2d1b6" />
      <rect x="0" y="852" width="1440" height="48" fill="#c3ad8c" />
    </svg>
  );
}

function WallpaperLiterasi() {
  return (
    <svg viewBox="0 0 1440 900" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="l-bg" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#edf0ff" />
          <stop offset="52%" stopColor="#f2f5ff" />
          <stop offset="100%" stopColor="#dce7ff" />
        </linearGradient>
        <radialGradient id="l-glow-a" cx="0.18" cy="0.20" r="0.45">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="l-glow-b" cx="0.86" cy="0.28" r="0.42">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="l-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="1440" height="900" fill="url(#l-bg)" />
      <rect width="1440" height="900" fill="url(#l-glow-a)" />
      <rect width="1440" height="900" fill="url(#l-glow-b)" />

      {/* Diagonal translucent modern ribbons */}
      <path d="M-40 310L1480 120V280L-40 470V310Z" fill="#4f46e5" fillOpacity="0.06" />
      <path d="M-40 530L1480 340V520L-40 710V530Z" fill="#0ea5e9" fillOpacity="0.08" />

      {/* Connected learning community constellation */}
      <g stroke="#6366f1" strokeOpacity="0.28" strokeWidth="1.5">
        <line x1="120" y1="150" x2="290" y2="210" />
        <line x1="290" y1="210" x2="200" y2="310" />
        <line x1="1170" y1="150" x2="1320" y2="220" />
        <line x1="1170" y1="150" x2="1080" y2="250" />
      </g>
      <g fill="#6366f1">
        <circle cx="120" cy="150" r="6" fillOpacity="0.55" />
        <circle cx="290" cy="210" r="5" fillOpacity="0.4" />
        <circle cx="200" cy="310" r="7" fillOpacity="0.35" />
        <circle cx="1170" cy="150" r="6" fillOpacity="0.5" />
        <circle cx="1320" cy="220" r="5" fillOpacity="0.38" />
        <circle cx="1080" cy="250" r="5" fillOpacity="0.35" />
      </g>

      {/* Left Wing: Smooth Area Chart Card */}
      <g transform="translate(92 316) rotate(-3)">
        <rect width="276" height="196" rx="22" fill="#ffffff" fillOpacity="0.90" stroke="#ffffff" strokeWidth="2" />
        <rect x="24" y="24" width="96" height="9" rx="4.5" fill="#3730a3" fillOpacity="0.88" />
        <rect x="24" y="42" width="60" height="5" rx="2.5" fill="#94a3b8" fillOpacity="0.6" />
        <path d="M24 152L72 118L120 132L172 86L238 66V162H24V152Z" fill="url(#l-area)" />
        <path d="M24 152L72 118L120 132L172 86L238 66" stroke="#4f46e5" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="72" cy="118" r="5" fill="#4f46e5" />
        <circle cx="172" cy="86" r="5" fill="#4f46e5" />
        <circle cx="238" cy="66" r="7" fill="#fbbf24" stroke="#4f46e5" strokeWidth="2.5" />
      </g>

      {/* Right Wing: Digital Rapor Preview Card */}
      <g transform="translate(1068 308) rotate(3)">
        <rect width="276" height="214" rx="22" fill="#ffffff" fillOpacity="0.92" stroke="#ffffff" strokeWidth="2" />
        <rect x="24" y="24" width="118" height="10" rx="5" fill="#1a73e8" />
        <circle cx="82" cy="116" r="44" fill="#eef2ff" />
        <path d="M82 116L82 72A44 44 0 0 1 124 130Z" fill="#4f46e5" />
        <path d="M82 116L124 130A44 44 0 0 1 48 144Z" fill="#38bdf8" />
        <circle cx="82" cy="116" r="22" fill="#ffffff" />
        <rect x="148" y="80" width="100" height="11" rx="5.5" fill="#c7d2fe" />
        <rect x="148" y="106" width="84" height="11" rx="5.5" fill="#bae6fd" />
        <rect x="148" y="132" width="92" height="11" rx="5.5" fill="#fde68a" />
        <rect x="148" y="160" width="58" height="18" rx="9" fill="#e0e7ff" />
      </g>

      <path d="M0 742C360 726 1080 726 1440 742V900H0V742Z" fill="#cbd5e1" fillOpacity="0.58" />
      <rect x="0" y="852" width="1440" height="48" fill="#94a3b8" fillOpacity="0.32" />
    </svg>
  );
}

function WallpaperHarmoni() {
  return (
    <svg viewBox="0 0 1440 900" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ha-bg" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7e6" />
          <stop offset="46%" stopColor="#f2f6fd" />
          <stop offset="100%" stopColor="#dce9fb" />
        </linearGradient>
        <radialGradient id="ha-sun" cx="0.5" cy="0.88" r="0.55">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#fef3c7" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#fef3c7" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ha-blue" cx="0.82" cy="0.18" r="0.42">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1440" height="900" fill="url(#ha-bg)" />
      <rect width="1440" height="900" fill="url(#ha-sun)" />
      <rect width="1440" height="900" fill="url(#ha-blue)" />

      {/* Concentric rising horizon arcs symbolizing equal opportunity */}
      <circle cx="720" cy="980" r="740" stroke="#93c5fd" strokeOpacity="0.34" strokeWidth="1.5" />
      <circle cx="720" cy="980" r="610" stroke="#60a5fa" strokeOpacity="0.28" strokeWidth="1.5" />
      <circle cx="720" cy="980" r="480" stroke="#f59e0b" strokeOpacity="0.30" strokeWidth="1.8" />

      {/* Layered soft hills */}
      <path d="M-20 640C280 560 520 680 820 610C1090 546 1280 630 1460 580V900H-20V640Z" fill="#93c5fd" fillOpacity="0.24" />
      <path d="M-20 710C300 660 620 740 940 690C1190 650 1340 710 1460 676V900H-20V710Z" fill="#1a73e8" fillOpacity="0.12" />

      {/* Left Wing: Paket A & B Harmony Cards */}
      <g transform="translate(106 250)">
        <g transform="rotate(-4 110 50)">
          <rect width="224" height="106" rx="22" fill="#ffffff" fillOpacity="0.92" stroke="#ffffff" strokeWidth="2" />
          <circle cx="50" cy="53" r="24" fill="#05194d" />
          <text x="50" y="61" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="800" fontFamily="Inter, sans-serif">A</text>
          <text x="90" y="48" fill="#0f172a" fontSize="17" fontWeight="800" fontFamily="Inter, sans-serif">Paket A</text>
          <text x="90" y="69" fill="#64748b" fontSize="12.5" fontWeight="500" fontFamily="Inter, sans-serif">Setara SD / MI</text>
        </g>

        <g transform="translate(26 146) rotate(3 110 50)">
          <rect width="224" height="106" rx="22" fill="#ffffff" fillOpacity="0.92" stroke="#ffffff" strokeWidth="2" />
          <circle cx="50" cy="53" r="24" fill="#0542e9" />
          <text x="50" y="61" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="800" fontFamily="Inter, sans-serif">B</text>
          <text x="90" y="48" fill="#0f172a" fontSize="17" fontWeight="800" fontFamily="Inter, sans-serif">Paket B</text>
          <text x="90" y="69" fill="#64748b" fontSize="12.5" fontWeight="500" fontFamily="Inter, sans-serif">Setara SMP / MTs</text>
        </g>
      </g>

      {/* Right Wing: Paket C + Graduation Badge */}
      <g transform="translate(1092 260)">
        <g transform="rotate(-3 112 50)">
          <rect width="230" height="106" rx="22" fill="#ffffff" fillOpacity="0.94" stroke="#ffffff" strokeWidth="2" />
          <circle cx="50" cy="53" r="24" fill="#f59e0b" />
          <text x="50" y="61" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="800" fontFamily="Inter, sans-serif">C</text>
          <text x="90" y="48" fill="#0f172a" fontSize="17" fontWeight="800" fontFamily="Inter, sans-serif">Paket C</text>
          <text x="90" y="69" fill="#64748b" fontSize="12.5" fontWeight="500" fontFamily="Inter, sans-serif">Setara SMA / MA</text>
        </g>

        {/* Minimal graduation cap emblem card */}
        <g transform="translate(24 148) rotate(4 100 60)">
          <rect width="206" height="126" rx="22" fill="#ffffff" fillOpacity="0.90" stroke="#ffffff" strokeWidth="2" />
          <polygon points="103,30 156,52 103,74 50,52" fill="#05194d" />
          <path d="M68 62V82C68 82 84 96 103 96C122 96 138 82 138 82V62L103 76L68 62Z" fill="#1a73e8" />
          <line x1="156" y1="52" x2="156" y2="86" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="156" cy="89" r="5" fill="#f59e0b" />
        </g>
      </g>

      <path d="M0 742C360 726 1080 726 1440 742V900H0V742Z" fill="#ebd9bc" />
      <rect x="0" y="852" width="1440" height="48" fill="#cbb089" />
    </svg>
  );
}

export function LoginWallpaper() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setIndex(i => (i + 1) % WALLPAPERS.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <>
      <div className="epk-bg" aria-hidden="true">
        <div className={`epk-bg-slide${index === 0 ? " is-active" : ""}`}>
          <WallpaperHayat />
        </div>
        <div className={`epk-bg-slide${index === 1 ? " is-active" : ""}`}>
          <WallpaperVokasi />
        </div>
        <div className={`epk-bg-slide${index === 2 ? " is-active" : ""}`}>
          <WallpaperLiterasi />
        </div>
        <div className={`epk-bg-slide${index === 3 ? " is-active" : ""}`}>
          <WallpaperHarmoni />
        </div>
      </div>

      <div className="epk-wp-picker" role="group" aria-label="Pilih latar halaman login">
        {WALLPAPERS.map((wp, i) => (
          <button
            key={wp.id}
            type="button"
            className={`epk-wp-dot${i === index ? " is-active" : ""}`}
            aria-label={`Latar: ${wp.label}`}
            aria-pressed={i === index}
            title={wp.label}
            onClick={() => setIndex(i)}
          />
        ))}
        <span className="epk-wp-label">{WALLPAPERS[index].label}</span>
      </div>
    </>
  );
}
