import { SIGN_IN_HOME, signInReturnSchema } from "@forkyou/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { SignInChoice } from "@/components/auth/sign-in-choice";
import { Card, Notice } from "@/components/ui";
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
  if (await getMe()) redirect(back.success ? back.data : SIGN_IN_HOME);

  return (
    <div className="mx-auto max-w-md pt-10">
      <Card className="flex flex-col items-center gap-4 p-7 text-center">
        {/* No line for her to say: Ember speaks only from someone's real numbers. */}
        {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
        <img
          src="/brand/ember-happy.svg"
          alt=""
          width={72}
          height={72}
          className="sticker ember-breathe"
        />
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          Sign in to ForkYou
        </h1>
        {error && (
          <Notice tone="danger" role="alert" className="w-full text-left text-pretty">
            {errors[error] ?? "Something went wrong. Please try again."}
          </Notice>
        )}
        <div className="flex w-full flex-col items-center gap-3">
          <SignInChoice next={back.success ? back.data : undefined} />
          <GitHubSignIn next={back.success ? back.data : undefined} pickAccount className="-mt-1" />
        </div>
        <p className="m-0 text-xs text-pretty text-muted">
          We only read your public GitHub profile.
        </p>
      </Card>
    </div>
  );
}
