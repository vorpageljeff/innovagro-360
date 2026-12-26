import { NextResponse } from "next/server";

export const sessionCookie = "crm_session";
export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
export const sessionError = () => NextResponse.json({message:"Sessão encerrada. Entre novamente."},
  {status:401, headers:{"Cache-Control":"no-store"}});

export async function webSession(action: "renew" | "logout", secret: string) {
  const base = process.env.CRM_API_URL?.replace(/\/$/, "");
  if (!base) throw new Error("CRM indisponível");
  return fetch(base + "/auth/web/" + action, {
    method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json"}, body:JSON.stringify({refresh_token:secret})
  });
}

// An old response from another tab must never overwrite the current login's access.
export async function accessName(secret: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return "crm_access_" + Array.from(new Uint8Array(bytes).slice(0,16), b=>b.toString(16).padStart(2,"0")).join("");
}

export function saveAccess(response: NextResponse, name: string, token: string, deadline: number) {
  response.cookies.set(name, token, {...cookieOptions, path:"/api/crm",
    expires:new Date(Math.min(Date.now()+13*60*1000, deadline*1000))});
}
