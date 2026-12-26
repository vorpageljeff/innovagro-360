import { accessName, cookieOptions, saveAccess, sessionCookie } from "../../web-session";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ message: "Origem inválida." }, { status: 403 });
  }
  const base = process.env.CRM_API_URL?.replace(/\/$/, "");
  if (!base) return NextResponse.json({ message: "Acesso ao servidor ainda não configurado." }, { status: 503 });
  try {
    const body = await request.json();
    if (typeof body.email !== "string" || typeof body.password !== "string") return NextResponse.json({ message: "Informe e-mail e senha." }, { status: 400 });
    const upstream = await fetch(`${base}/auth/web/login`, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email, password: body.password, organization_slug: process.env.CRM_ORGANIZATION_SLUG ?? "voragon" }),
    });
    const data = await upstream.json();
    if (!upstream.ok || typeof data.access_token !== "string" || typeof data.refresh_token !== "string" || !Number.isFinite(data.expires_at)) return NextResponse.json({ message: "Não foi possível entrar. Confira e-mail e senha." }, { status: upstream.status === 401 ? 401 : 502 });
    const response = NextResponse.json({ authenticated: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie, data.refresh_token, {...cookieOptions,path:"/",expires:new Date(data.expires_at*1000)});
    saveAccess(response,await accessName(data.refresh_token),data.access_token,data.expires_at);
    response.cookies.delete("innovagro_session");
    response.cookies.set("crm_access","",{...cookieOptions,path:"/api/crm",maxAge:0});
    return response;
  } catch {
    return NextResponse.json({ message: "Servidor indisponível. Tente novamente." }, { status: 502 });
  }
}
