/** Estrelas de avaliação (só leitura). */
export function Stars({ value, size = 16, label = true, count }: { value: number | null; size?: number; label?: boolean; count?: number }) {
  if (value === null) return <span className="text-xs text-muted">Sem avaliações</span>;
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${value} de 5 estrelas${count !== undefined ? `, ${count} avaliações` : ""}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <defs><linearGradient id={`st${i}-${Math.round(value * 10)}`}><stop offset={`${Math.max(0, Math.min(1, value - i + 1)) * 100}%`} stopColor="#E3A008" /><stop offset="0" stopColor="var(--color-line-strong)" /></linearGradient></defs>
          <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill={`url(#st${i}-${Math.round(value * 10)})`} />
        </svg>
      ))}
      {label && <span className="ml-0.5 text-sm font-bold text-white">{value.toFixed(1)}</span>}
      {count !== undefined && <span className="text-xs text-muted">({count})</span>}
    </span>
  );
}
