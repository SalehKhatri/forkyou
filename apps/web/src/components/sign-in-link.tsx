"use client";

import { usePathname } from "next/navigation";
import { ButtonLink } from "./ui";

/** Not on /login, which is itself a sign-in: it would say the same twice. */
export function SignInLink() {
  const path = usePathname();
  if (path === "/login") return null;
  return (
    <ButtonLink href="/login" variant="primary" size="sm">
      Sign in
    </ButtonLink>
  );
}
