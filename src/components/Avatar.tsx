import { LogoMark } from "./Logo";

/** Foto de perfil redonda. Administração: símbolo da Nhonga Seguro. Sem foto: iniciais. */
export function Avatar({ name, src, brand, size = 40 }: { name: string; src?: string | null; brand?: boolean; size?: number }) {
  const style = { width: size, height: size };
  if (brand) {
    return (
      <span style={style} title="Nhonga Seguro" className="on-dark inline-flex shrink-0 items-center justify-center rounded-full border border-brand/50 bg-[#090909]">
        <LogoMark size={Math.round(size * 0.78)} />
      </span>
    );
  }
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`Foto de ${name}`} style={style} className="shrink-0 rounded-full border border-line object-cover" />;
  }
  const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <span style={{ ...style, fontSize: Math.max(11, Math.round(size * 0.38)) }} aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#3B0710] font-bold text-on-brand">
      {initials}
    </span>
  );
}
