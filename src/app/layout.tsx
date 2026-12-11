import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: { default: "Nhonga Seguro", template: "%s · Nhonga Seguro" },
  description: "Negocie com confiança. Transacione com segurança. Transações digitais seguras em Moçambique.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-MZ">
      <body className="flex min-h-dvh flex-col">
        <Header />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-ink-800">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted">
            <span>© {new Date().getFullYear()} Nhonga Seguro · Maputo, Moçambique</span>
            <div className="flex flex-wrap gap-5">
              <Link href="/termos" className="text-muted hover:text-white">Termos</Link>
              <Link href="/privacidade" className="text-muted hover:text-white">Privacidade</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
