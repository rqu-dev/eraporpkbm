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
      <rect width="64" height="64" rx="16" fill="#153B68" />
      <path d="M12 16C20 14 26 17 32 21C38 17 44 14 52 16V35C44 33 38 35 32 39C26 35 20 33 12 35V16Z" stroke="white" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 22V38" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M19 24H25M19 29H25M39 24H45M39 29H45" stroke="#72E0CF" strokeWidth="2.5" strokeLinecap="round" />
      <text x="32" y="53" textAnchor="middle" fill="white" fontSize="11.5" fontWeight="800" fontFamily="Arial, Helvetica, sans-serif" letterSpacing="1.6">PK</text>
    </svg>
  );
}
