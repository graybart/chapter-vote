/**
 * Optional single sign-on settings (OpenID Connect). Everything comes from
 * environment variables, and with none of them set the app only has its own
 * password accounts. See "Advanced: single sign-on" in the README.
 */

export type OidcConfig = {
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Shown on the login page, e.g. "Continue with Chapter ID". */
  name: string;
  /** Members run elections and manage accounts. */
  adminGroup: string;
  /** Members run elections. Optional. */
  officerGroup: string | undefined;
  sessionHours: number;
};

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** Returns null when SSO is not configured; throws when it is half-configured. */
export function parseOidcConfig(env: Env): OidcConfig | null {
  const get = (key: string) => env[key]?.trim() || undefined;

  const required = {
    OIDC_ISSUER: get("OIDC_ISSUER"),
    OIDC_CLIENT_ID: get("OIDC_CLIENT_ID"),
    OIDC_CLIENT_SECRET: get("OIDC_CLIENT_SECRET"),
    OIDC_ADMIN_GROUP: get("OIDC_ADMIN_GROUP"),
  };
  const missing = Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length === Object.keys(required).length) return null;
  if (missing.length > 0) throw new Error(`missing ${missing.join(", ")}`);

  // The ID token is trusted because it comes straight from the issuer over
  // TLS, so plain HTTP is only acceptable on this machine.
  const issuer = new URL(required.OIDC_ISSUER!);
  if (issuer.protocol !== "https:" && !LOCAL_HOSTS.includes(issuer.hostname)) {
    throw new Error("OIDC_ISSUER must use https");
  }

  const sessionHours = Number(get("OIDC_SESSION_HOURS") ?? 8);
  if (!(sessionHours > 0)) {
    throw new Error("OIDC_SESSION_HOURS must be a positive number");
  }

  return {
    issuer: required.OIDC_ISSUER!,
    clientId: required.OIDC_CLIENT_ID!,
    clientSecret: required.OIDC_CLIENT_SECRET!,
    name: get("OIDC_NAME") ?? "single sign-on",
    adminGroup: required.OIDC_ADMIN_GROUP!,
    officerGroup: get("OIDC_OFFICER_GROUP"),
    sessionHours,
  };
}

/** What a person's groups allow, or null if they may not sign in at all. */
export function accessForGroups(
  groups: unknown,
  config: Pick<OidcConfig, "adminGroup" | "officerGroup">,
): { canManageAccounts: boolean } | null {
  if (!Array.isArray(groups)) return null;
  if (groups.includes(config.adminGroup)) return { canManageAccounts: true };
  if (config.officerGroup && groups.includes(config.officerGroup)) {
    return { canManageAccounts: false };
  }
  return null;
}

/**
 * Reduces a callback URL to a path inside the admin pages, so a crafted link
 * can't send someone elsewhere (or back to the login page) after sign-in.
 */
export function adminPath(callbackUrl: unknown): string {
  if (typeof callbackUrl !== "string") return "/admin";
  try {
    const { pathname, search } = new URL(callbackUrl, "http://localhost");
    if (
      /^\/admin(\/|$)/.test(pathname) &&
      !/^\/admin\/login(\/|$)/.test(pathname)
    ) {
      return pathname + search;
    }
  } catch {
    // Not a URL: fall through to the dashboard.
  }
  return "/admin";
}

function load(): OidcConfig | null {
  try {
    return parseOidcConfig(process.env);
  } catch (error) {
    // Leave SSO off rather than taking voting down with it.
    console.error(`Single sign-on is off: ${(error as Error).message}`);
    return null;
  }
}

export const oidc = load();
