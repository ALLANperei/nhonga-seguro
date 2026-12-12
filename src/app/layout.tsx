import type { Metadata, Viewport } from "next";
import { InstallPrompt } from "@/components/InstallPrompt";
import Link from "next/link";
import "./globals.css";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: { default: "Nhonga Seguro", template: "%s · Nhonga Seguro" },
  description: "Negocie com confiança. Transacione com segurança. Transações digitais seguras em Moçambique.",
  icons: { icon: "/icons/favicon-32.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Nhonga", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#090909", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-MZ">
      <body className="flex min-h-dvh flex-col">
        <Header />
        <div className="flex-1">{children}</div>
        <div className="fixed inset-x-0 bottom-4 z-10 flex justify-center px-4 sm:hidden"><InstallPrompt /></div>
        <footer className="border-t border-ink-800">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted">
            <span>© {new Date().getFullYear()} Nhonga Seguro · Maputo, Moçambique</span>
            <div className="flex flex-wrap gap-5">
              <Link href="/seguranca" className="font-semibold text-white hover:text-brand-bright">Regras de segurança</Link>
              <Link href="/termos" className="text-muted hover:text-white">Termos</Link>
              <Link href="/privacidade" className="text-muted hover:text-white">Privacidade</Link>
              <Link href="/pagamentos" className="text-muted hover:text-white">Pagamentos e reembolsos</Link>
              <Link href="/instalar" className="text-muted hover:text-white">Instalar app</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
