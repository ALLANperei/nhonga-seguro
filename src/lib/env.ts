import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  // Segredo para assinar cookies temporários e calcular HMAC dos códigos OTP. Mínimo 32 caracteres.
  APP_SECRET: z.string().min(32, "APP_SECRET tem de ter pelo menos 32 caracteres"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SMS_PROVIDER: z.enum(["console", "none"]).default("console"),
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
