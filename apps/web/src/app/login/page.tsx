import { signInReturnSchema } from "@forkyou/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { Card } from "@/components/ui";
import { getMe } from "@/lib/api.server";

export const metadata: Metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  state: "Your sign-in link expired. Please try again.",
  github: "GitHub didn't accept the sign-in. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  // Back to the friend link or profile you came from (`next`), if it's one sign-in allows.
  const back = signInReturnSchema.safeParse(next);
  if (await getMe()) redirect(back.success ? back.data : "/dashboard");

  return (
    <div className="mx-auto max-w-sm pt-10">
      <Card className="space-y-5 p-7 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Sign in to ForkYou</h1>
        {error && (
          <p role="alert" className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-danger">
            {errors[error] ?? "Something went wrong. Please try again."}
          </p>
        )}
        <GitHubSignIn next={back.success ? back.data : undefined} />
        <p className="text-xs text-muted">We only read your public GitHub profile.</p>
      </Card>
    </div>
  );
}
