import argon2 from "argon2";

export type PinCheck = { ok: true } | { ok: false; reason: string };

/** Regras do PIN Nhonga: 6 dígitos, sem sequências óbvias nem dígitos repetidos. */
export function checkPinStrength(pin: string, phone?: string): PinCheck {
  if (!/^\d{6}$/.test(pin)) return { ok: false, reason: "O PIN tem de ter exatamente 6 dígitos." };
  if (/^(\d)\1{5}$/.test(pin)) return { ok: false, reason: "O PIN não pode ter o mesmo dígito repetido." };
  const asc = "0123456789012345", desc = "9876543210987654";
  if (asc.includes(pin) || desc.includes(pin)) return { ok: false, reason: "O PIN não pode ser uma sequência (ex.: 123456)." };
  if (phone && phone.replace(/\D/g, "").endsWith(pin)) return { ok: false, reason: "O PIN não pode ser parte do seu número." };
  return { ok: true };
}

// Parâmetros argon2id (OWASP): 19 MiB de memória, 2 iterações, 1 linha.
const OPTS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPin(pin: string) {
  return argon2.hash(pin, OPTS);
}

// Hash fixo usado quando o utilizador não existe, para o tempo de resposta ser igual.
let dummy: Promise<string> | null = null;

export async function verifyPin(hash: string | null, pin: string): Promise<boolean> {
  if (!hash) {
    dummy ??= argon2.hash("000000-nao-usado", OPTS);
    await argon2.verify(await dummy, pin).catch(() => false);
    return false;
  }
  try {
    return await argon2.verify(hash, pin);
  } catch {
    return false;
  }
}
