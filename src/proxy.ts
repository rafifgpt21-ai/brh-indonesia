import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "brhid_session";

/**
 * Narrow auth-gate proxy strictly scoped to protected /redaksi routes.
 * Public portal traffic (/ and all reader routes) NEVER invokes this proxy,
 * eliminating ~99.5% of Edge/Proxy invocations on Vercel.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/redaksi/masuk")) {
    return NextResponse.next();
  }

  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!hasCookie) {
    const loginUrl = new URL("/redaksi/masuk", request.url);
    if (pathname !== "/redaksi" || search) {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/redaksi", "/redaksi/((?!masuk).*)"],
};
