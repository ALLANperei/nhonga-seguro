const tz = "Africa/Maputo";
export const fmtDate = (d: Date) => new Intl.DateTimeFormat("pt-PT", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
export const fmtDateTime = (d: Date) => new Intl.DateTimeFormat("pt-PT", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
/** "há 5 min", "há 3 h", "há 2 dias", depois a data. */
export function timeAgo(d: Date, now = Date.now()) {
  const s = Math.max(0, Math.round((now - d.getTime()) / 1000));
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 30 * 86400) { const n = Math.floor(s / 86400); return `há ${n} dia${n > 1 ? "s" : ""}`; }
  return fmtDate(d);
}
