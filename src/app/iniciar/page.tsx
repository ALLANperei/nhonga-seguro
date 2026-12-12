import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { settings } from "@/server/tx";
import { isAdminAccount } from "@/server/avatar";
import { rihaEnabled } from "@/lib/env";
import { kindFromCategory } from "@/lib/nhonga-kinds";
import { AdminOnly } from "@/components/AdminOnly";
import { NhongaWizard, type WizardPrefill } from "@/components/NhongaWizard";

export const metadata = { title: "Iniciar Nhonga" };

const userCard = (u: { username: string | null; displayName: string; id: string; avatarVersion: number }) =>
  u.username ? { username: u.username, name: u.displayName, avatar: u.avatarVersion > 0 ? `/api/avatar/${u.id}?v=${u.avatarVersion}` : null } : null;
const pickUser = { id: schema.users.id, username: schema.users.username, displayName: schema.users.displayName, avatarVersion: schema.users.avatarVersion, email: schema.users.email, googleSub: schema.users.googleSub, status: schema.users.status };

export default async function Page({ searchParams }: { searchParams: Promise<{ anuncio?: string; pedido?: string; para?: string }> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][]).toString();
  const me = await requireUser(`/iniciar${qs ? `?${qs}` : ""}`);
  if (me.isAdmin) return <AdminOnly />;
  const prefill: WizardPrefill = {};

  // A partir de um anúncio: eu sou o comprador e o vendedor é o dono do anúncio.
  if (sp.anuncio && /^[0-9a-f-]{36}$/i.test(sp.anuncio)) {
    const [l] = await db.select({ id: schema.listings.id, title: schema.listings.title, description: schema.listings.description, price: schema.listings.priceCents,
      status: schema.listings.status, sellerId: schema.listings.sellerId, delivery: schema.listings.deliveryConditions, cat: schema.categories.slug })
      .from(schema.listings).innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId)).where(eq(schema.listings.id, sp.anuncio)).limit(1);
    if (l && l.status === "published" && l.sellerId !== me.id) {
      const [s] = await db.select(pickUser).from(schema.users).where(eq(schema.users.id, l.sellerId)).limit(1);
      Object.assign(prefill, { listingId: l.id, listingTitle: l.title, role: "buyer", roleLocked: true, counterpart: s ? userCard(s) : null, counterpartLocked: true,
        title: l.title, description: l.description, amount: String(l.price / 100), kind: kindFromCategory(l.cat), deliveryTerms: l.delivery });
    }
  } else if (sp.pedido && /^[0-9a-f-]{36}$/i.test(sp.pedido)) {
    // A partir de um pedido de compra: eu sou o vendedor e o comprador é quem publicou o pedido.
    const [r] = await db.select({ title: schema.purchaseRequests.title, description: schema.purchaseRequests.description, max: schema.purchaseRequests.budgetMaxCents,
      status: schema.purchaseRequests.status, buyerId: schema.purchaseRequests.buyerId, cat: schema.categories.slug })
      .from(schema.purchaseRequests).innerJoin(schema.categories, eq(schema.categories.id, schema.purchaseRequests.categoryId)).where(eq(schema.purchaseRequests.id, sp.pedido)).limit(1);
    if (r && r.status === "open" && r.buyerId !== me.id) {
      const [b] = await db.select(pickUser).from(schema.users).where(eq(schema.users.id, r.buyerId)).limit(1);
      if (b?.username) Object.assign(prefill, { role: "seller", roleLocked: true, counterpart: userCard(b), counterpartLocked: true,
        title: r.title, description: `Em resposta ao seu pedido: ${r.description}`, amount: r.max ? String(r.max / 100) : "", kind: kindFromCategory(r.cat) });
    }
  } else if (sp.para && /^[a-z0-9_]{3,30}$/.test(sp.para)) {
    // A partir de um perfil (/u/nome).
    const [u] = await db.select(pickUser).from(schema.users).where(sql`lower(${schema.users.username}) = ${sp.para}`).limit(1);
    if (u && u.id !== me.id && u.status === "active" && !isAdminAccount(u)) prefill.counterpart = userCard(u);
  }

  const s = await settings();
  return (
    <main className="px-4 py-8 sm:py-12">
      <NhongaWizard me={me.username ?? me.displayName} prefill={prefill} commissionBps={s.commissionBps} payer={s.commissionPayer} riha={rihaEnabled()} />
    </main>
  );
}
