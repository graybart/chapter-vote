import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe Auth.js config — no DB or bcrypt imports, so it can run in
 * middleware. Providers are attached in src/auth.ts (Node runtime only).
 */
export const authConfig = {
  pages: { signIn: "/admin/login" },
  session: { strategy: "jwt" },
  callbacks: {
    authorized({ auth, request }) {
      const { nextUrl, method } = request;
      // Voter pages are only ever read; ballots go to /api/vote. Next.js would
      // otherwise run any admin action, sign-in included, posted to them,
      // which gets around a login that a proxy puts in front of /admin.
      if (/^\/vote(\/|$)/.test(nextUrl.pathname)) {
        return method === "GET" || method === "HEAD"
          ? true
          : new Response("Method not allowed", { status: 405 });
      }
      const isProtected =
        nextUrl.pathname.startsWith("/admin") &&
        !nextUrl.pathname.startsWith("/admin/login");
      if (isProtected) return !!auth?.user;
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "admin";
        token.isOwner = user.isOwner ?? false;
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      session.user.role =
        (token.role as "admin" | "observer" | undefined) ?? "admin";
      session.user.isOwner = (token.isOwner as boolean | undefined) ?? false;
      return session;
    },
  },
  providers: [], // filled in src/auth.ts
} satisfies NextAuthConfig;
