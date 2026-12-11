const tz = "Africa/Maputo";
export const fmtDate = (d: Date) => new Intl.DateTimeFormat("pt-PT", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
export const fmtDateTime = (d: Date) => new Intl.DateTimeFormat("pt-PT", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
