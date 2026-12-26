import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const reply = (message: string, status: number) =>
    NextResponse.json({message}, {status, headers: {"Cache-Control": "no-store"}});
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply("Origem inválida.", 403);
  const base = process.env.CRM_API_URL?.replace(/\/$/, "");
  if (!base) return reply("Serviço indisponível.", 503);
  try {
    const {action, email, otp, password, phone, code} = await request.json();
    const target = action === "register" ? ["register/phone", {phone, code}]
      : action === "request" ? ["recovery/request", {email}]
      : action === "confirm" ? ["recovery/confirm", {email, otp, password}] : null;
    if (!target) return reply("Operação inválida.", 400);
    const response = await fetch(base + "/auth/" + target[0], {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(23000),
      headers: {"Content-Type":"application/json"}, body: JSON.stringify(target[1])
    });
    if (response.ok) return reply("OK", 200);
    const {detail} = await response.json();
    return reply(typeof detail === "string" ? detail : "Confira os dados e tente novamente.", response.status);
  } catch {
    return reply("Serviço indisponível. Tente novamente.", 502);
  }
}
