import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { signIn } from "@/auth";
import { adminPath, oidc } from "@/lib/oidc";

/** Starts single sign-on. A route because pages can't set cookies. */
export async function GET(request: NextRequest) {
  if (!oidc) redirect("/admin/login");
  await signIn("oidc", {
    redirectTo: adminPath(request.nextUrl.searchParams.get("callbackUrl")),
  });
}
