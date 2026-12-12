import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  // Segredo para assinar cookies temporários e calcular HMAC dos códigos OTP. Mínimo 32 caracteres.
  APP_SECRET: z.string().min(32, "APP_SECRET tem de ter pelo menos 32 caracteres"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SMS_PROVIDER: z.enum(["console", "none"]).default("console"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // E-mails (Google) com acesso ao painel de administração, separados por vírgula.
  ADMIN_EMAILS: z.string().default(""),
  SUPPORT_EMAIL: z.string().default(""),
  // RIHA (riha.co.mz): pagamentos automáticos por M-Pesa, e-Mola e BIM. Sem chave, fica o pagamento manual.
  RIHA_SECRET_KEY: z.string().regex(/^sk_(test|live)_[A-Za-z0-9_]+$/, "RIHA_SECRET_KEY deve começar por sk_test_ ou sk_live_").optional().or(z.literal("")),
  RIHA_WEBHOOK_SECRET: z.string().regex(/^whsec_[A-Za-z0-9_]+$/, "RIHA_WEBHOOK_SECRET deve começar por whsec_").optional().or(z.literal("")),
  RIHA_API_BASE: z.string().url().default("https://riha.co.mz/v1"),
});

let cached: z.infer<typeof schema> | null = null;
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Configuração inválida: " + parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; "));
  }
  cached = parsed.data;
  return cached;
}

export const phoneLoginEnabled = () => env().SMS_PROVIDER !== "none";
export const googleEnabled = () => !!(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);
/** Entrada de teste sem Google: só com DEV_LOGIN=1 e o site em localhost. Nunca em produção real. */
export const devLoginEnabled = () => process.env.DEV_LOGIN === "1" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env().APP_URL);
export const adminEmails = () => env().ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
/** RIHA ligado só com as duas chaves (pagamento + webhook). */
export const rihaEnabled = () => !!(env().RIHA_SECRET_KEY && env().RIHA_WEBHOOK_SECRET);
export const rihaLive = () => !!env().RIHA_SECRET_KEY?.startsWith("sk_live_");
