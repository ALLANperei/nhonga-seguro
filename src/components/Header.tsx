import Link from "next/link";
import { currentUser } from "@/server/session";
import { logoutAction } from "@/server/auth-actions";
import { Logo } from "./Logo";
import { ButtonLink, Button } from "./ui";

export async function Header() {
  const me = await currentUser();
  return (
    <header className="border-b border-ink-800">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4" aria-label="Principal">
        <Link href="/" aria-label="Nhonga Seguro, início"><Logo size={34} /></Link>
        <div className="order-3 flex w-full gap-6 text-[15px] font-semibold sm:order-none sm:w-auto">
          <Link href="/marketplace" className="text-snow hover:text-white">Marketplace</Link>
          <Link href="/#como-funciona" className="text-snow hover:text-white">Como funciona</Link>
        </div>
        <div className="flex items-center gap-2">
          {me ? (
            <>
              <ButtonLink href="/conta" variant="ghost" className="px-3">{me.displayName.split(" ")[0]}</ButtonLink>
              <form action={logoutAction}><Button variant="secondary" type="submit" className="px-3.5">Sair</Button></form>
            </>
          ) : (
            <>
              <ButtonLink href="/entrar" variant="ghost" className="px-3.5">Entrar</ButtonLink>
              <ButtonLink href="/registar" className="px-4">Criar conta</ButtonLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
