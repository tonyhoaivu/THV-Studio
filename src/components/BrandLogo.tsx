interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="thv_grad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#168BFF" />
            <stop offset="100%" stopColor="#00D4FF" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="8" fill="#192337" stroke="url(#thv_grad)" strokeWidth="1.75" />
        <path
          d="M13 11.5L25.5 18L13 24.5V11.5Z"
          fill="url(#thv_grad)"
        />
        <path
          d="M9.5 10V26"
          stroke="#00D4FF"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span className="text-[15px] font-bold tracking-tight text-white">
          TONYHOAIVU <span className="text-[#00D4FF] font-semibold">STUDIO</span>
        </span>
      )}
    </div>
  );
}
