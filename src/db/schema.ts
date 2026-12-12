import {
  pgTable, pgEnum, uuid, varchar, text, timestamp, integer, bigint, bigserial,
  serial, jsonb, char, boolean, smallint, uniqueIndex, index, check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userStatus = pgEnum("user_status", ["pending_verification", "active", "suspended"]);
export const otpPurpose = pgEnum("otp_purpose", ["register", "recover_pin"]);
export const listingStatus = pgEnum("listing_status", ["pending_review", "published", "rejected", "paused", "sold"]);
export const txStatus = pgEnum("tx_status", [
  "invitation_pending", "negotiation", "awaiting_payment", "payment_under_review", "execution",
  "delivery_submitted", "release_pending", "completed", "refund_pending", "refunded", "dispute_open", "cancelled",
]);
export const txRole = pgEnum("tx_role", ["buyer", "seller"]);
export const payProvider = pgEnum("pay_provider", ["mpesa", "emola", "mcash", "riha"]);
export const paymentStatus = pgEnum("payment_status", ["submitted", "confirmed", "rejected"]);
export const payoutKind = pgEnum("payout_kind", ["release", "refund"]);
export const commissionPayer = pgEnum("commission_payer", ["seller", "buyer", "split"]);
export const disputeStatus = pgEnum("dispute_status", ["open", "resolved"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: varchar("phone", { length: 20 }), // E.164 verificado por SMS (quando houver fornecedor)
  pinHash: text("pin_hash"), // argon2id; o PIN nunca é guardado
  googleSub: varchar("google_sub", { length: 64 }),
  contactPhone: varchar("contact_phone", { length: 20 }), // indicado pelo utilizador, não verificado
  displayName: varchar("display_name", { length: 80 }).notNull(),
  username: varchar("username", { length: 30 }),
  email: varchar("email", { length: 254 }),
  status: userStatus("status").notNull().default("pending_verification"),
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  // Foto de perfil: WEBP 320x320, sem metadados, em base64. avatarVersion muda a cada troca (para o cache).
  avatar: text("avatar"),
  bio: varchar("bio", { length: 300 }),
  verified: boolean("verified").notNull().default(false), // "Vendedor verificado" — dado pela administração
  avatarVersion: integer("avatar_version").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("users_phone_uq").on(t.phone),
  uniqueIndex("users_username_uq").on(sql`lower(${t.username})`),
  uniqueIndex("users_google_sub_uq").on(t.googleSub),
]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: char("token_hash", { length: 64 }).notNull(), // sha256 do token; o token só existe no cookie
  userAgent: varchar("user_agent", { length: 300 }),
  ip: varchar("ip", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)]);

export const otpCodes = pgTable("otp_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: varchar("phone", { length: 20 }).notNull(),
  purpose: otpPurpose("purpose").notNull(),
  codeHash: char("code_hash", { length: 64 }).notNull(), // HMAC-SHA256 do código
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("otp_phone_idx").on(t.phone, t.purpose)]);

// Contadores para limitar tentativas (login, OTP, registo). Uma linha por chave.
export const throttles = pgTable("throttles", {
  key: varchar("key", { length: 200 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  description: text("description"),
  parentId: integer("parent_id"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const listings = pgTable("listings", {
  id: uuid("id").primaryKey().defaultRandom(),
  sellerId: uuid("seller_id").notNull().references(() => users.id),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull(),
  priceCents: bigint("price_cents", { mode: "number" }).notNull(), // centavos de MZN
  deliveryConditions: text("delivery_conditions").notNull(),
  status: listingStatus("status").notNull().default("pending_review"),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  views: integer("views").notNull().default(0),
  featured: boolean("featured").notNull().default(false), // "Destaque" — escolhido pela administração
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("listings_status_idx").on(t.status, t.publishedAt),
  index("listings_category_idx").on(t.categoryId),
  check("listings_price_positive", sql`${t.priceCents} > 0`),
]);

// Registo só de acrescento. A aplicação nunca faz UPDATE nem DELETE nesta tabela.
export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actorUserId: uuid("actor_user_id"),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entity_type", { length: 40 }),
  entityId: varchar("entity_id", { length: 64 }),
  metadata: jsonb("metadata"),
  ip: varchar("ip", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const securityEvents = pgTable("security_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  type: varchar("type", { length: 60 }).notNull(),
  userId: uuid("user_id"),
  ip: varchar("ip", { length: 64 }),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Configuração da plataforma ----------
export const paymentDestinations = pgTable("payment_destinations", {
  id: serial("id").primaryKey(),
  provider: payProvider("provider").notNull(),
  number: varchar("number", { length: 20 }).notNull(),
  holderName: varchar("holder_name", { length: 120 }).notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  active: integer("active").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey().default(1),
  commissionBps: integer("commission_bps").notNull().default(2000), // 2000 = 20%
  commissionPayer: commissionPayer("commission_payer").notNull().default("seller"),
  paymentDeadlineHours: integer("payment_deadline_hours").notNull().default(48),
  // Com o RIHA ligado, permitir também o pagamento manual por comprovativo (reserva).
  allowManualPayments: boolean("allow_manual_payments").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("settings_singleton", sql`${t.id} = 1`), check("settings_bps", sql`${t.commissionBps} between 0 and 5000`)]);

// ---------- Transações ----------
export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ref: varchar("ref", { length: 24 }).notNull(),
  listingId: uuid("listing_id").references(() => listings.id),
  buyerId: uuid("buyer_id").references(() => users.id),
  sellerId: uuid("seller_id").references(() => users.id),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull(),
  status: txStatus("status").notNull().default("invitation_pending"),
  inviteTokenHash: char("invite_token_hash", { length: 64 }),
  // Assistente "Iniciar Nhonga" (8 passos): o que se negoceia, respostas próprias desse tipo e método de pagamento combinado.
  kind: varchar("kind", { length: 30 }),
  details: jsonb("details"),
  paymentMethod: varchar("payment_method", { length: 10 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("tx_ref_uq").on(t.ref),
  uniqueIndex("tx_invite_uq").on(t.inviteTokenHash),
  index("tx_buyer_idx").on(t.buyerId), index("tx_seller_idx").on(t.sellerId), index("tx_status_idx").on(t.status),
]);

// Cada versão do acordo é imutável; uma alteração cria uma versão nova.
export const agreements = pgTable("agreements", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  version: integer("version").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  commissionBps: integer("commission_bps").notNull(),
  commissionPayer: commissionPayer("commission_payer").notNull(),
  deliveryTerms: text("delivery_terms").notNull(),
  deliveryDays: integer("delivery_days").notNull(),
  specialTerms: text("special_terms").notNull().default(""),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  buyerAcceptedAt: timestamp("buyer_accepted_at", { withTimezone: true }),
  sellerAcceptedAt: timestamp("seller_accepted_at", { withTimezone: true }),
  rejectedAt: timestamp("rejected_at", { withTimezone: true }),
  rejectedBy: uuid("rejected_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("agreement_version_uq").on(t.txId, t.version), check("agreement_amount_pos", sql`${t.amountCents} > 0`)]);

export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  agreementId: uuid("agreement_id").notNull().references(() => agreements.id),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),        // o que o comprador paga
  commissionCents: bigint("commission_cents", { mode: "number" }).notNull(),
  sellerReceivesCents: bigint("seller_receives_cents", { mode: "number" }).notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("invoice_agreement_uq").on(t.agreementId)]);

export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  uploaderId: uuid("uploader_id").notNull().references(() => users.id),
  kind: varchar("kind", { length: 20 }).notNull(), // receipt | delivery | dispute
  mime: varchar("mime", { length: 40 }).notNull(),
  size: integer("size").notNull(),
  sha256: char("sha256", { length: 64 }).notNull(),
  data: text("data_b64").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  provider: payProvider("provider").notNull(),
  destinationId: integer("destination_id").references(() => paymentDestinations.id), // null nos pagamentos RIHA
  providerRef: varchar("provider_ref", { length: 40 }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidAtText: varchar("paid_at_text", { length: 40 }).notNull(),
  receiptFileId: uuid("receipt_file_id").references(() => files.id),
  status: paymentStatus("status").notNull().default("submitted"),
  submittedBy: uuid("submitted_by").notNull().references(() => users.id),
  reviewedBy: uuid("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  gatewayPaymentId: varchar("gateway_payment_id", { length: 60 }), // pay_… do RIHA
  gatewayFeeCents: bigint("gateway_fee_cents", { mode: "number" }),  // taxa do RIHA (6%), paga pela Nhonga
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // A mesma referência do M-Pesa/e-Mola não pode ser usada duas vezes (exceto se foi rejeitada).
  uniqueIndex("payment_ref_uq").on(t.provider, sql`upper(${t.providerRef})`).where(sql`${t.status} <> 'rejected'`),
  index("payment_status_idx").on(t.status),
]);

export const payouts = pgTable("payouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  kind: payoutKind("kind").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  commissionCents: bigint("commission_cents", { mode: "number" }).notNull().default(0),
  provider: payProvider("provider").notNull(),
  toNumber: varchar("to_number", { length: 20 }).notNull(),
  reference: varchar("reference", { length: 60 }).notNull(),
  note: text("note"),
  recordedBy: uuid("recorded_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("payout_tx_uq").on(t.txId)]);

export const disputes = pgTable("disputes", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  openedBy: uuid("opened_by").notNull().references(() => users.id),
  reason: varchar("reason", { length: 60 }).notNull(),
  details: text("details").notNull(),
  previousStatus: txStatus("previous_status").notNull(),
  status: disputeStatus("status").notNull().default("open"),
  decision: payoutKind("decision"),
  decisionNote: text("decision_note"),
  decidedBy: uuid("decided_by"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Mensagens e acontecimentos da sala. Nunca são alterados nem apagados.
export const txEvents = pgTable("tx_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  actorId: uuid("actor_id"),
  type: varchar("type", { length: 40 }).notNull(), // message | system
  body: text("body").notNull(),
  fileId: uuid("file_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("tx_events_tx_idx").on(t.txId, t.id)]);

export const notifications = pgTable("notifications", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  txId: uuid("tx_id"),
  text: text("text").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notif_user_idx").on(t.userId, t.id)]);

// Fotos dos anúncios (já reduzidas e convertidas para WEBP, sem metadados como GPS).
export const listingImages = pgTable("listing_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  size: integer("size").notNull(),
  data: text("data_b64").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("listing_images_listing_idx").on(t.listingId, t.position)]);

// ---------- RIHA (pagamentos automáticos) ----------
/** Cada sessão de pagamento criada no RIHA para uma fatura. */
export const gatewayCheckouts = pgTable("gateway_checkouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  buyerId: uuid("buyer_id").notNull().references(() => users.id),
  sessionId: varchar("session_id", { length: 80 }).notNull(),
  url: text("url").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("open"), // open | completed | expired | failed
  failureCode: varchar("failure_code", { length: 40 }),
  livemode: boolean("livemode").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("gw_session_uq").on(t.sessionId), index("gw_invoice_idx").on(t.invoiceId)]);

/** Eventos recebidos do RIHA (para ignorar repetidos e para auditoria). */
export const gatewayEvents = pgTable("gateway_events", {
  id: varchar("id", { length: 80 }).primaryKey(),
  type: varchar("type", { length: 60 }).notNull(),
  livemode: boolean("livemode").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Bloqueio de IP ----------
export const ipBans = pgTable("ip_bans", {
  ip: varchar("ip", { length: 64 }).primaryKey(),
  reason: text("reason").notNull(),
  level: integer("level").notNull().default(1), // 1: 1 h · 2: 24 h · 3+: 7 dias
  until: timestamp("until", { withTimezone: true }).notNull(),
  createdBy: uuid("created_by"), // null = automático
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Avaliações (depois de uma Nhonga concluída) ----------
export const reviews = pgTable("reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  txId: uuid("tx_id").notNull().references(() => transactions.id),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id),
  revieweeId: uuid("reviewee_id").notNull().references(() => users.id),
  role: varchar("role", { length: 10 }).notNull(), // papel de quem é avaliado: seller | buyer
  rating: smallint("rating").notNull(),
  comment: varchar("comment", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("reviews_tx_reviewer_uq").on(t.txId, t.reviewerId),
  index("reviews_reviewee_idx").on(t.revieweeId, t.createdAt),
  check("reviews_rating_range", sql`${t.rating} between 1 and 5`),
]);

// ---------- Pedidos de compra ("procuro…") ----------
export const purchaseRequests = pgTable("purchase_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  buyerId: uuid("buyer_id").notNull().references(() => users.id),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull(),
  budgetMinCents: bigint("budget_min_cents", { mode: "number" }),
  budgetMaxCents: bigint("budget_max_cents", { mode: "number" }),
  status: varchar("status", { length: 10 }).notNull().default("open"), // open | closed | removed
  views: integer("views").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("preq_status_idx").on(t.status, t.createdAt)]);

// ---------- Pedidos de recuperação de conta ----------
export const recoveryRequests = pgTable("recovery_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 254 }).notNull(),
  username: varchar("username", { length: 30 }),
  contact: varchar("contact", { length: 60 }).notNull(),
  details: text("details").notNull(),
  ip: varchar("ip", { length: 64 }),
  status: varchar("status", { length: 10 }).notNull().default("open"), // open | done
  handledBy: uuid("handled_by"),
  handledAt: timestamp("handled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
