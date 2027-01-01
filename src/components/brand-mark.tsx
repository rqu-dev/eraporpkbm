export function BrandIcon({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="brand-mark-svg"
    >
      <defs>
        <linearGradient id="epkBrandBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E528E" />
          <stop offset="100%" stopColor="#0E2847" />
        </linearGradient>
        <linearGradient id="epkBrandAccent" x1="16" y1="20" x2="48" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#89F0E0" />
          <stop offset="100%" stopColor="#48C9B6" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#epkBrandBg)" />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#72E0CF" strokeOpacity="0.32" strokeWidth="1.5" />
      <path
        d="M13 18.5C20.5 16.5 26.5 18.8 32 22.8C37.5 18.8 43.5 16.5 51 18.5V35.5C43.5 33.5 37.5 35.8 32 39.8C26.5 35.8 20.5 33.5 13 35.5V18.5Z"
        fill="#FFFFFF"
        fillOpacity="0.08"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M32 23V39.2" stroke="url(#epkBrandAccent)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M19.5 24.5H26M19.5 29.8H26M38 24.5H44.5M38 29.8H44.5" stroke="url(#epkBrandAccent)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="14" r="2.2" fill="#72E0CF" />
      <text
        x="32"
        y="54"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11.5"
        fontWeight="800"
        fontFamily="Segoe UI, Arial, Helvetica, sans-serif"
        letterSpacing="2"
      >
        PK
      </text>
    </svg>
  );
}
