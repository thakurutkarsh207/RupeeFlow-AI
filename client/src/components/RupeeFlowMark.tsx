export default function RupeeFlowMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <text
        x="5"
        y="24"
        fill="currentColor"
        fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
        fontSize="23"
        fontWeight="700"
      >
        ₹
      </text>
      <path d="M21 24C25 22 27 18 26 12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="m22.5 14 3-3 3 2.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
