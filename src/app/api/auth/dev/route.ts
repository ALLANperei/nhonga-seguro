import { NextResponse, type NextRequest } from "next/server";
import { devLoginEnabled, env } from "@/lib/env";
import { upsertGoogleUser } from "@/server/users";
import { createSession } from "@/server/session";

// Só para testes locais (DEV_LOGIN=1 e APP_URL em localhost). Simula uma conta Google.
export async function POST(req: NextRequest) {
  if (!devLoginEnabled()) return new NextResponse("Não encontrado", { status: 404 });
  const fd = await req.formData();
  const email = String(fd.get("email") ?? "").toLowerCase().slice(0, 100);
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return new NextResponse("E-mail inválido", { status: 400 });
  const u = await upsertGoogleUser({ sub: `dev-${email}`, email, name: String(fd.get("name") ?? email.split("@")[0]).slice(0, 80) });
  await createSession(u.id);
  return NextResponse.redirect(new URL("/conta", env().APP_URL), 303);
}
