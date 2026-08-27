import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "mise_session";

/**
 * Chequeo optimista: sin cookie de sesión → /login. La validación real del
 * token vive en lib/auth.ts (getSessionUser), en el servidor.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (pathname === "/login") {
    // Con cookie, el login no tiene sentido: a la app (si el token es
    // inválido, getCurrentUser lo devuelve al login igualmente).
    if (hasSession) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Todo menos estáticos; /api valida por su cuenta (401 en vez de redirect).
  matcher: ["/((?!api|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|webp|ico)).*)"],
};
