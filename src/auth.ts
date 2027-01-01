import NextAuth, { customFetch, type Profile } from "next-auth";
import type { OIDCConfig } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { authConfig } from "@/auth.config";
import { accessForGroups, oidc } from "@/lib/oidc";

/** Optional single sign-on; see src/lib/oidc.ts. */
const oidcProvider: OIDCConfig<Profile> | null = oidc && {
  id: "oidc",
  name: oidc.name,
  type: "oidc",
  issuer: oidc.issuer,
  clientId: oidc.clientId,
  clientSecret: oidc.clientSecret,
  checks: ["pkce", "state", "nonce"],
  authorization: { params: { scope: "openid profile email groups" } },
  // Read the profile and groups from the userinfo endpoint, as not every
  // provider repeats them in the ID token.
  idToken: false,
  // Give up quickly when the provider is down, so the password form appears.
  [customFetch]: (input, init) =>
    fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
};

/**
 * Finds or creates the account for a single sign-on user, by the provider's
 * permanent ID. Password accounts are never matched or linked.
 */
async function upsertSsoAdmin(
  issuer: string,
  subject: string,
  profile: Profile,
  canManageAccounts: boolean,
) {
  const name =
    profile.name?.trim() || profile.preferred_username?.trim() || "Officer";
  const [admin] = await db
    .insert(admins)
    .values({ name, oidcIssuer: issuer, oidcSubject: subject, role: "admin" })
    .onConflictDoUpdate({
      target: [admins.oidcIssuer, admins.oidcSubject],
      // Officers made view-only on the Accounts page stay that way.
      set: canManageAccounts ? { name, role: "admin" } : { name },
    })
    .returning();
  return admin;
}

/**
 * Auth against the `admins` table: passwords, plus single sign-on if set up.
 * Individual accounts so created_by / closed_by on elections and contests are
 * attributable.
 * A magic-link provider (Resend/SMTP) can be added here later without
 * schema changes.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  pages: { ...authConfig.pages, error: "/admin/login" },
  callbacks: {
    ...authConfig.callbacks,
    signIn({ account, profile }) {
      if (account?.provider !== "oidc") return true;
      return !!oidc && !!accessForGroups(profile?.groups, oidc);
    },
    async jwt(params) {
      const { account, profile, token } = params;
      if (account?.provider !== "oidc") return authConfig.callbacks.jwt(params);

      // First call after a single sign-on; `signIn` above has passed.
      const access = oidc && accessForGroups(profile?.groups, oidc);
      if (!oidc || !access || !profile?.sub) return null;
      const admin = await upsertSsoAdmin(
        oidc.issuer,
        profile.sub,
        profile,
        access.canManageAccounts,
      );
      return {
        ...token,
        id: admin.id,
        name: admin.name,
        role: admin.role,
        isOwner: false,
        ssoManager: access.canManageAccounts,
        ssoExpiresAt: Date.now() + oidc.sessionHours * 3_600_000,
      };
    },
  },
  providers: [
    ...(oidcProvider ? [oidcProvider] : []),
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "")
          .toLowerCase()
          .trim();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const [admin] = await db
          .select()
          .from(admins)
          .where(eq(admins.email, email));
        if (!admin?.passwordHash) return null;

        const ok = await bcrypt.compare(password, admin.passwordHash);
        if (!ok) return null;

        return {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
          isOwner: admin.isOwner,
        };
      },
    }),
  ],
});
