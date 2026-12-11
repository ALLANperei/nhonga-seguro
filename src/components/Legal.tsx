export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">Versão provisória de dezembro de 2026. Pode ser atualizada; avisaremos dentro da plataforma.</p>
      <div className="mt-8 flex flex-col gap-6 text-[15px] leading-relaxed text-snow [&_h2]:mt-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </main>
  );
}
