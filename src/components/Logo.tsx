function Arc({ color }: { color: string }) {
  return (
    <>
      <path d="M20.5 44.8 A30 30 0 0 1 76 35" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <polygon points="80.5,42.8 82.1,31.5 69.9,38.5" fill={color} stroke={color} strokeWidth="3" strokeLinejoin="round" />
    </>
  );
}

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
      <g><Arc color="#A7192D" /></g>
      <g transform="rotate(180 50 50)"><Arc color="var(--color-white)" /></g>
    </svg>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="flex items-baseline gap-1.5 whitespace-nowrap text-xl leading-none tracking-tight">
        <span className="font-extrabold text-white">Nhonga</span>
        <span className="font-medium text-brand-bright">Seguro</span>
      </span>
    </span>
  );
}
