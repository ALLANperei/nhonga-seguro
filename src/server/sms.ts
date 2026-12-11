import "server-only";
import { env } from "@/lib/env";

export interface SmsProvider {
  send(toE164: string, text: string): Promise<void>;
}

// Só para desenvolvimento: escreve a mensagem no terminal. Bloqueado em produção (ver sms()).
class ConsoleSms implements SmsProvider {
  async send(to: string, text: string) {
    console.info(`[SMS de desenvolvimento] para ${to}: ${text}`);
  }
}

class NoSms implements SmsProvider {
  async send() {
    throw new Error("Nenhum fornecedor de SMS configurado.");
  }
}

export function sms(): SmsProvider {
  if (process.env.NODE_ENV === "production" && env().SMS_PROVIDER === "console" && process.env.ALLOW_CONSOLE_SMS !== "1") {
    throw new Error("SMS_PROVIDER=console não é permitido em produção. Configure um fornecedor de SMS.");
  }
  // Para produção: acrescente aqui o fornecedor contratado (ex.: uma classe que chama a API dele).
  return env().SMS_PROVIDER === "console" ? new ConsoleSms() : new NoSms();
}
