import {
  pgTable, pgEnum, uuid, varchar, text, timestamp, integer, bigint, bigserial,
  serial, jsonb, char, uniqueIndex, index, check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userStatus = pgEnum("user_status", ["pending_verification", "active", "suspended"]);
export const otpPurpose = pgEnum("otp_purpose", ["register", "recover_pin"]);
export const listingStatus = pgEnum("listing_status", ["pending_review", "published", "rejected", "paused", "sold"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: varchar("phone", { length: 20 }).notNull(), // E.164, ex.: +258841234567
  pinHash: text("pin_hash").notNull(), // argon2id; o PIN nunca é guardado
  displayName: varchar("display_name", { length: 80 }).notNull(),
  username: varchar("username", { length: 30 }),
  email: varchar("email", { length: 254 }),
  status: userStatus("status").notNull().default("pending_verification"),
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("users_phone_uq").on(t.phone),
  uniqueIndex("users_username_uq").on(sql`lower(${t.username})`),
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
