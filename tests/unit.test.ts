import { describe, it, expect, beforeAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { normalizeMzPhone, formatMzPhone, maskMzPhone } from "../src/lib/phone";
import { checkPinStrength, hashPin, verifyPin } from "../src/lib/pin";
import { formatMzn, parseMznToCents } from "../src/lib/money";
import { safeNext } from "../src/server/forms";

beforeAll(() => { process.env.APP_SECRET = "x".repeat(40); process.env.DATABASE_URL = "postgres://unused"; });

describe("telefone", () => {
  it("aceita formatos comuns", () => {
    for (const s of ["84 123 4567", "841234567", "+258841234567", "258 84 123 4567", "00258841234567", "(84) 123-4567"])
      expect(normalizeMzPhone(s)).toBe("+258841234567");
  });
  it("recusa números inválidos e texto malicioso", () => {
    for (const s of ["81 123 4567", "88 123 4567", "8412345", "84123456789", "' OR '1'='1", "<script>", "+351912345678", "", "8".repeat(40)])
      expect(normalizeMzPhone(s)).toBeNull();
  });
  it("formata e mascara", () => {
    expect(formatMzPhone("+258841234567")).toBe("+258 84 123 4567");
    expect(maskMzPhone("+258841234567")).toBe("+258 84 *** **67");
  });
});

describe("PIN", () => {
  it("recusa PINs fracos", () => {
    for (const p of ["12345", "1234567", "abcdef", "111111", "123456", "654321", "890123"]) expect(checkPinStrength(p).ok).toBe(false);
    expect(checkPinStrength("234567", "+258841234567").ok).toBe(false);
  });
  it("aceita PIN razoável", () => expect(checkPinStrength("482915").ok).toBe(true));
  it("guarda só o hash argon2id e verifica", async () => {
    const h = await hashPin("482915");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("482915");
    expect(await verifyPin(h, "482915")).toBe(true);
    expect(await verifyPin(h, "482916")).toBe(false);
    expect(await verifyPin(null, "482915")).toBe(false);
  });
});

describe("dinheiro", () => {
  it("formata em MT", () => {
    expect(formatMzn(3000000)).toBe("30 000,00 MT");
    expect(formatMzn(50)).toBe("0,50 MT");
    expect(formatMzn(123456789012)).toBe("1 234 567 890,12 MT");
  });
  it("lê valores escritos por pessoas", () => {
    expect(parseMznToCents("30 000")).toBe(3000000);
    expect(parseMznToCents("30.000,50")).toBe(3000050);
    expect(parseMznToCents("30000.5")).toBe(3000050);
    expect(parseMznToCents("15 000 MT")).toBe(1500000);
  });
  it("recusa lixo", () => {
    for (const s of ["", "abc", "-100", "1e9", "30,000,00,0", "' OR 1=1--", "9".repeat(30)]) expect(parseMznToCents(s)).toBeNull();
  });
});

describe("redirecionamento", () => {
  it("só caminhos internos", () => {
    expect(safeNext("/anuncios/novo")).toBe("/anuncios/novo");
    for (const s of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", undefined]) expect(safeNext(s)).toBe("/conta");
  });
});

describe("assinatura de cookies", async () => {
  const { sign, unsign } = await import("../src/lib/crypto");
  it("deteta alterações", () => {
    const v = sign({ phone: "+258841234567" });
    expect(unsign<{ phone: string }>(v)?.phone).toBe("+258841234567");
    const [body, mac] = v.split(".");
    const forged = Buffer.from(JSON.stringify({ phone: "+258849999999" })).toString("base64url");
    expect(unsign(`${forged}.${mac}`)).toBeNull();
    expect(unsign(`${body}.${"0".repeat(64)}`)).toBeNull();
    expect(unsign("lixo")).toBeNull();
  });
});

describe("fatura e comissão", async () => {
  const { computeInvoice } = await import("../src/lib/tx-rules");
  it("20% paga pelo vendedor", () => expect(computeInvoice(3200000, 2000, "seller")).toEqual({ totalCents: 3200000, commissionCents: 640000, sellerReceivesCents: 2560000 }));
  it("20% paga pelo comprador", () => expect(computeInvoice(1000000, 2000, "buyer")).toEqual({ totalCents: 1200000, commissionCents: 200000, sellerReceivesCents: 1000000 }));
  it("dividida, sem perder centavos", () => {
    const r = computeInvoice(1001, 2000, "split");
    expect(r.totalCents - r.sellerReceivesCents).toBe(r.commissionCents);
  });
  it("recusa valores impossíveis", () => {
    expect(() => computeInvoice(0, 2000, "seller")).toThrow();
    expect(() => computeInvoice(100, 9000, "seller")).toThrow();
    expect(() => computeInvoice(1.5, 2000, "seller")).toThrow();
  });
});

describe("ficheiros", async () => {
  vi.mock("../src/db", () => ({ db: {}, schema: {} }));
  const { sniffMime } = await import("../src/server/files");
  it("identifica pela assinatura, não pelo nome", () => {
    expect(sniffMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffMime(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffMime(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffMime(Buffer.from("<html>"))).toBeNull();
  });
});
