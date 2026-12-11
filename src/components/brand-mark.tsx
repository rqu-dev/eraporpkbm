export function BrandIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="brand-mark-svg"
    >
      <defs>
        <linearGradient id="erapor-mark-bg" x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E5FD9" />
          <stop offset="1" stopColor="#1649B8" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#erapor-mark-bg)" className="brand-mark-bg" />
      <text x="16" y="18.8" textAnchor="middle" fill="white" fontSize="8.6" fontWeight="800" fontFamily="Arial, Helvetica, sans-serif" letterSpacing="0.3">PKBM</text>
      <rect x="8.8" y="22.2" width="14.4" height="1.4" rx="0.7" fill="#86EFAC" opacity="0.95" />
    </svg>
  );
}
