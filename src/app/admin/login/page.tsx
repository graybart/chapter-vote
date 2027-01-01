import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { adminPath, oidc } from "@/lib/oidc";
import { PasswordForm, SsoLink } from "./login-form";

export const dynamic = "force-dynamic"; // SSO settings are read at runtime

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  // See src/lib/login-error.ts.
  const problem = params.problem ?? params.error;
  const ssoUrl = `/admin/login/sso?callbackUrl=${encodeURIComponent(
    adminPath(params.callbackUrl),
  )}`;

  // Go straight to single sign-on, except after signing out or a failed
  // attempt (either would loop), or when asked for the password form.
  if (
    oidc &&
    problem === undefined &&
    params.signedout === undefined &&
    params.password === undefined
  ) {
    redirect(ssoUrl);
  }

  return (
    <div className="flex justify-center pt-12">
      <Card variant="elevated" className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="m3-headline">Admin sign in</CardTitle>
          <CardDescription>
            Election officers only. Voters use the link or QR code shared at
            the meeting.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {oidc && (
            <div className="mb-6 flex flex-col gap-5">
              {problem !== undefined && (
                <p
                  role="alert"
                  className="m3-body rounded-sm bg-error-container px-4 py-3 text-on-error-container"
                >
                  {problem === "AccessDenied"
                    ? `Your ${oidc.name} account isn’t in a group that can run elections.`
                    : `Couldn’t sign you in with ${oidc.name}. Try again, or use a password.`}
                </p>
              )}
              <SsoLink href={ssoUrl} name={oidc.name} />
              <p className="m3-body text-on-surface-variant">
                Or use a password account:
              </p>
            </div>
          )}
          <PasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
