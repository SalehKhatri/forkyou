"use client";

import { usePathname } from "next/navigation";
import { ButtonLink } from "./ui";

/** Not on a page that is itself a sign-in (/login, a friend link): it would say the same twice. */
export function SignInLink() {
  const path = usePathname();
  if (path === "/login" || path.startsWith("/f/")) return null;
  return (
    <ButtonLink href="/login" variant="primary" size="sm">
      Sign in
    </ButtonLink>
  );
}
