import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";

const protectedPrefixes = [
  "/dashboard",
  "/accounts",
  "/transactions",
  "/goals",
  "/tax",
  "/advisor",
];

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isProtected = protectedPrefixes.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isProtected && !req.auth) {
    const loginUrl = new URL("/login", req.nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
