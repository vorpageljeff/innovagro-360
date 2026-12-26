import { NextRequest, NextResponse } from "next/server";
import { accessName, cookieOptions, sessionCookie, webSession } from "../../web-session";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null,{status:403});
  const secret = request.cookies.get(sessionCookie)?.value;
  const response = NextResponse.redirect(new URL("/login", request.url),303);
  if (secret) {
    try { await webSession("logout",secret); } catch { /* Clear the browser even if offline upstream. */ }
    response.cookies.set(await accessName(secret),"",{...cookieOptions,path:"/api/crm",maxAge:0});
  }
  response.cookies.set(sessionCookie,"",{...cookieOptions,path:"/",maxAge:0});
  response.cookies.delete("innovagro_session");
  return response;
}
