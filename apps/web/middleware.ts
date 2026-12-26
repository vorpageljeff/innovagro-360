import { NextRequest, NextResponse } from "next/server";
import { sessionCookie, webSession } from "./app/api/web-session";

export async function middleware(request: NextRequest) {
  const secret = request.cookies.get(sessionCookie)?.value;
  if (secret) {
    try {
      const check = await webSession("renew",secret);
      if (check.ok) return NextResponse.next();
      if (check.status !== 401) throw new Error();
    } catch {
      return new NextResponse("CRM temporariamente indisponível. Recarregue em instantes.",{status:503});
    }
  }
  const login = new URL("/login",request.url);
  login.searchParams.set("next",request.nextUrl.pathname + request.nextUrl.search);
  if (secret) login.searchParams.set("expired","1");
  return NextResponse.redirect(login);
}
export const config = { matcher: ["/dashboard/:path*", "/crm/:path*", "/instagram/:path*", "/whatsapp/:path*", "/agenda/:path*", "/clientes/:path*", "/projetos/:path*", "/equipe/:path*", "/financeiro/:path*", "/indicadores/:path*", "/copiloto/:path*", "/configuracoes/:path*"] };
