import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "brhid_session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/login" || pathname === "/admin/login") {
    return NextResponse.redirect(new URL("/redaksi/masuk", request.url));
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return NextResponse.redirect(new URL("/redaksi", request.url));
  }

  const isRedaksiProtected =
    pathname === "/redaksi" ||
    (pathname.startsWith("/redaksi/") && !pathname.startsWith("/redaksi/masuk"));

  if (isRedaksiProtected) {
    const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    if (!hasCookie) {
      const loginUrl = new URL("/redaksi/masuk", request.url);
      if (pathname !== "/redaksi" || search) {
        loginUrl.searchParams.set("next", `${pathname}${search}`);
      }
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/redaksi/:path*", "/login", "/admin/:path*"],
};
