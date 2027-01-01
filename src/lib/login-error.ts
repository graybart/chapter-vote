/**
 * Renames Auth.js's `?error=` on redirects to the login page to `?problem=`.
 * Some login proxies (NetBird's, for one) take `error` in any address as their
 * own failed sign-in and show their error page instead of ours.
 */
export function renameLoginError(location: string): string {
  const { pathname } = new URL(location, "http://localhost");
  if (pathname !== "/admin/login") return location;
  return location.replace(/([?&])error=/, "$1problem=");
}
