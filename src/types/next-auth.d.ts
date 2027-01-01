import type { DefaultSession } from "next-auth";

export type AdminRole = "admin" | "observer";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: AdminRole;
      canManageAccounts: boolean;
    } & DefaultSession["user"];
  }
  interface User {
    role?: AdminRole;
    isOwner?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: AdminRole;
    isOwner?: boolean;
    /** Single sign-on only: in the admin group at sign-in. */
    ssoManager?: boolean;
    /** Single sign-on only: when the session ends, in ms since the epoch. */
    ssoExpiresAt?: number;
  }
}
