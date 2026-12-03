"use client";

import { useSignOut } from "@/lib/use-sign-out";
import { Button } from "./ui";

export function SignOutButton() {
  const signOut = useSignOut();
  return (
    <Button type="button" variant="quiet" onClick={signOut}>
      Sign out
    </Button>
  );
}
