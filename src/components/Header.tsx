import Link from "next/link";
import { cookies } from "next/headers";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { logoutAction } from "@/server/auth-actions";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { avatarOf } from "@/server/avatar";
import { ButtonLink } from "./ui";
import { ThemeToggle } from "./ThemeToggle";
import { UserMenu } from "./UserMenu";
import { SessionWatch } from "./SessionWatch";

const I = {
  search: <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  bell: <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 004 0" /></svg>,
  home: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg>,
  swap: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg>,
  plus: <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>,
  user: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
  shield: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></svg>,
};

const menuItem = "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-snow hover:bg-ink-800 hover:text-white";

export async function Header() {
  const me = await currentUser();
  const theme = (await cookies()).get("tema")?.value === "light" ? "light" : "dark";
  const unread = me ? (await db.select({ n: sql<number>`count(*)::int` }).from(schema.notifications)
    .where(and(eq(schema.notifications.userId, me.id), isNull(schema.notifications.readAt))))[0].n : 0;
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-ink-950/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-5" aria-label="Principal">
          <Link href="/" aria-label="Nhonga Seguro, início" className="shrink-0"><Logo size={32} /></Link>
          <div className="ml-4 hidden gap-5 text-[15px] font-semibold lg:flex">
            <Link href="/marketplace" className="text-snow hover:text-white">Marketplace</Link>
            <Link href="/pedidos" className="text-snow hover:text-white">Pedidos</Link>
            <Link href="/categorias" className="text-snow hover:text-white">Categorias</Link>
            {me && !me.isAdmin && <Link href="/transacoes" className="text-snow hover:text-white">As minhas Nhongas</Link>}
            {me?.isAdmin && <Link href="/admin" className="text-pending hover:text-white">Administração</Link>}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/pesquisa" aria-label="Pesquisar" className="press flex size-11 items-center justify-center rounded-(--radius-control) text-snow hover:bg-ink-800">{I.search}</Link>
            <ThemeToggle initial={theme} className={me ? "max-sm:hidden" : ""} />
            {me ? (
              <>
                <Link href="/notificacoes" aria-label={`Notificações${unread ? ` (${unread} por ler)` : ""}`} className="press relative flex size-11 items-center justify-center rounded-(--radius-control) text-snow hover:bg-ink-800">
                  {I.bell}
                  {unread > 0 && <span className="absolute right-1 top-1 min-w-5 rounded-full bg-brand px-1 text-center text-[11px] font-bold leading-5 text-on-brand">{unread > 9 ? "9+" : unread}</span>}
                </Link>
                <UserMenu trigger={<><Avatar {...avatarOf(me)} size={32} /><span className="hidden max-w-28 truncate text-[15px] font-semibold md:inline">{me.isAdmin ? "Administração" : me.displayName.split(" ")[0]}</span></>}>
                  <div className="border-b border-line px-3 pb-2 pt-1.5"><p className="truncate font-bold text-white">{me.displayName}</p>{me.username && <p className="truncate text-xs text-muted">@{me.username}</p>}</div>
                  {!me.isAdmin && <Link href="/perfil" className={menuItem}>O meu perfil</Link>}
                  <Link href="/conta" className={menuItem}>Conta e segurança</Link>
                  <div className="flex min-h-11 items-center justify-between rounded-lg pl-3 text-[15px] font-semibold text-snow sm:hidden">Tema claro / escuro<ThemeToggle initial={theme} /></div>
                  {!me.isAdmin && <Link href="/perfil#anuncios" className={menuItem}>Os meus anúncios</Link>}
                  {me.isAdmin && <Link href="/admin" className={menuItem}>Administração</Link>}
                  <form action={logoutAction} className="mt-1 border-t border-line pt-1">
                    <button type="submit" className={`${menuItem} w-full text-danger hover:text-danger`}>Sair</button>
                  </form>
                </UserMenu>
                {!me.isAdmin && <ButtonLink href="/anuncios/novo" className="ml-1 px-5 max-sm:hidden">VENDER</ButtonLink>}
              </>
            ) : (
              <>
                <ButtonLink href="/entrar" variant="ghost" className="px-3.5 max-sm:hidden">Iniciar sessão</ButtonLink>
                <ButtonLink href="/registar" className="px-4">Criar conta</ButtonLink>
              </>
            )}
          </div>
        </nav>
      </header>
      {me && <SessionWatch />}
      {/* Barra inferior no telemóvel: o botão mais importante (Vender) ao centro, a vermelho. */}
      <nav aria-label="Navegação rápida" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5 text-[11px] font-semibold text-snow">
          <Link href="/" className="flex flex-col items-center gap-0.5 py-1.5">{I.home}Início</Link>
          <Link href="/marketplace" className="flex flex-col items-center gap-0.5 py-1.5">{I.search}Explorar</Link>
          {me?.isAdmin ? (
            <Link href="/admin" className="-mt-5 flex flex-col items-center gap-1"><span className="flex size-14 items-center justify-center rounded-full bg-brand text-on-brand shadow-lg ring-4 ring-ink-950">{I.shield}</span><span className="font-bold text-white">Admin</span></Link>
          ) : (
            <Link href="/anuncios/novo" className="-mt-5 flex flex-col items-center gap-1"><span className="flex size-14 items-center justify-center rounded-full bg-brand text-on-brand shadow-lg ring-4 ring-ink-950">{I.plus}</span><span className="font-bold text-white">Vender</span></Link>
          )}
          <Link href={me ? (me.isAdmin ? "/admin#transacoes" : "/transacoes") : "/pedidos"} className="flex flex-col items-center gap-0.5 py-1.5">{I.swap}{me && !me.isAdmin ? "Nhongas" : me ? "Nhongas" : "Pedidos"}</Link>
          <Link href={me ? (me.isAdmin ? "/conta" : "/perfil") : "/entrar"} className="flex flex-col items-center gap-0.5 py-1.5">{I.user}{me ? "Perfil" : "Entrar"}</Link>
        </div>
      </nav>
    </>
  );
}
