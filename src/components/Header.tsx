import Link from "next/link";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { logoutAction } from "@/server/auth-actions";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { avatarOf } from "@/server/avatar";
import { ButtonLink, Button } from "./ui";

export async function Header() {
  const me = await currentUser();
  const unread = me ? (await db.select({ n: sql<number>`count(*)::int` }).from(schema.notifications)
    .where(and(eq(schema.notifications.userId, me.id), isNull(schema.notifications.readAt))))[0].n : 0;
  return (
    <header className="border-b border-ink-800">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4" aria-label="Principal">
        <Link href="/" aria-label="Nhonga Seguro, início"><Logo size={34} /></Link>
        <div className="order-3 flex w-full gap-6 text-[15px] font-semibold sm:order-none sm:w-auto">
          <Link href="/marketplace" className="text-snow hover:text-white">Marketplace</Link>
          {me ? <Link href="/transacoes" className="text-snow hover:text-white">Transações</Link> : <Link href="/#como-funciona" className="text-snow hover:text-white">Como funciona</Link>}
          {me?.isAdmin && <Link href="/admin" className="text-pending hover:text-white">Admin</Link>}
        </div>
        <div className="flex items-center gap-2">
          {me ? (
            <>
              <Link href="/notificacoes" aria-label={`Notificações${unread ? ` (${unread} por ler)` : ""}`} className="press relative flex size-11 items-center justify-center rounded-(--radius-control) text-snow hover:bg-ink-800">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 004 0" /></svg>
                {unread > 0 && <span className="absolute right-1.5 top-1.5 min-w-5 rounded-full bg-brand px-1 text-center text-[11px] font-bold leading-5">{unread > 9 ? "9+" : unread}</span>}
              </Link>
              <ButtonLink href="/conta" variant="ghost" className="gap-2 px-2"><Avatar {...avatarOf(me)} size={30} /><span className="max-[380px]:hidden">{me.displayName.split(" ")[0]}</span></ButtonLink>
              <form action={logoutAction}><Button variant="secondary" type="submit" className="px-3.5">Sair</Button></form>
            </>
          ) : (
            <>
              <ButtonLink href="/entrar" variant="ghost" className="px-3.5 max-sm:hidden">Entrar</ButtonLink>
              <ButtonLink href="/entrar" className="px-4">Criar conta</ButtonLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
