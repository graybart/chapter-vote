"use client";

import { useActionState } from "react";
import { authenticate } from "@/lib/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordForm() {
  const [errorMessage, formAction, isPending] = useActionState(
    authenticate,
    undefined,
  );

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="redirectTo" value="/admin" />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email or username</Label>
        <Input
          id="email"
          name="email"
          type="text"
          autoComplete="username"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {errorMessage && (
        <p className="m3-body rounded-sm bg-error-container px-4 py-3 text-on-error-container">
          {errorMessage}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={isPending}
        disabledReason="Signing you in…"
      >
        {isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

/** A plain link: next/link would prefetch it and start a sign-in. */
export function SsoLink({ href, name }: { href: string; name: string }) {
  return (
    <a href={href} className={buttonVariants({ size: "lg" })}>
      Continue with {name}
    </a>
  );
}
