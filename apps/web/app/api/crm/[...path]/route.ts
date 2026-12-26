import { accessName, saveAccess, sessionCookie, sessionError, webSession } from "../../web-session";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const error = (message: string, status: number) => NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const route = path.join("/");
  if (!/^(invitations|import|leads(?:\/[0-9a-f-]{36}\/(?:activities|settings|messages))?|automations(?:\/(?:[0-9a-f-]{36}|simulate))?|evolution\/(?:status|connect|dashboard|leads(?:\/[0-9a-f-]{36}\/(?:draft|send|conversation|read))?|inbox|message-template|ai\/status)|instagram\/leads(?:\/[0-9a-f-]{36}\/(?:conversation|sent))?)$/.test(route)) return error("Recurso não encontrado.", 404);
  if (request.method === "POST" && request.headers.get("origin") !== request.nextUrl.origin) return error("Origem inválida.", 403);
  const base = process.env.CRM_API_URL?.replace(/\/$/, "");
  if (!base) return error("O CRM ainda não está conectado ao servidor. Nenhum dado será salvo neste navegador.", 503);
  const canInvite = route === "invitations" && request.method === "GET";
  const secret = request.cookies.get(sessionCookie)?.value;
  if (!secret) return sessionError();
  const name = await accessName(secret);
  let token = request.cookies.get(name)?.value;
  let deadline = 0;
  try {
    const raw = request.method === "POST" ? await request.text() : undefined;
    if (raw && new TextEncoder().encode(raw).length > 1_000_000) return error("Arquivo muito grande. Importe até 100 contatos por lote.", 413);
    if (raw) JSON.parse(raw);
    const query = request.method === "GET" ? request.nextUrl.search : "";
    const send = () => fetch(`${base}/${canInvite ? "auth/me" : `crm/${route}`}${query}`, {
      method: request.method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: raw,
    });
    let upstream = token ? await send() : null;
    // Only an explicit authentication rejection precedes application writes.
    // Never retry a timeout, network error or ambiguous server response.
    if (!upstream || upstream.status === 401) {
      const renewal = await webSession("renew",secret);
      if (renewal.status === 401) return sessionError();
      if (!renewal.ok) return error("Não foi possível renovar o acesso. Tente novamente.",503);
      const renewed = await renewal.json();
      if (typeof renewed.access_token !== "string" || !Number.isFinite(renewed.expires_at)) throw new Error();
      token = renewed.access_token;
      deadline = renewed.expires_at;
      upstream = await send();
    }
    const data = await upstream.json();
    if (!upstream.ok) {
      if (upstream.status === 401) return sessionError();
      return error(typeof data.detail === "string" ? data.detail : "Não foi possível concluir a operação. Confira os dados e tente novamente.", upstream.status);
    }
    const response = NextResponse.json(canInvite ? {allowed:data.permissions?.includes("team.invite") === true} : data,
      {headers:{"Cache-Control":"no-store"}});
    if (deadline && token) saveAccess(response,name,token,deadline);
    return response;
  } catch {
    return error("Não foi possível confirmar a operação no servidor. Recarregue os contatos antes de tentar novamente.", 502);
  }
}
export const GET = handle;
export const POST = handle;
