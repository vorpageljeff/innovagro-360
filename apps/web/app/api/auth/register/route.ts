import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const fail = (message: string, status: number) => NextResponse.json({message}, {status});
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("Origem inválida.", 403);
  const base = process.env.CRM_API_URL?.replace(/\/$/, "");
  if (!base) return fail("Cadastro indisponível.", 503);
  try {
    const {email, full_name, password, code, phone, otp} = await request.json();
    const res = await fetch(base + "/auth/register", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: {"Content-Type":"application/json"}, body: JSON.stringify({email, full_name, password, code, phone, otp})
    });
    if (!res.ok) {
      const {detail} = await res.json();
      return fail(typeof detail === "string" ? detail : "Confira os dados, o WhatsApp e os códigos.", res.status);
    }
    return NextResponse.json({registered:true}, {status:201});
  } catch {
    return fail("Não foi possível confirmar o cadastro. Tente entrar antes de repetir.", 502);
  }
}
