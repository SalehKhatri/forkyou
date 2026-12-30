import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WelcomeForm } from "@/components/welcome/welcome-form";
import { getApiKeys, getMe } from "@/lib/api.server";
import { asksHeardFrom, welcomeReturn } from "@/lib/welcome";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

/** The welcome step (ADR 0032): once per account, then on to where you were headed. */
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const back = welcomeReturn((await searchParams).next);
  const me = await getMe();
  if (!me) redirect(`/login?next=${encodeURIComponent(back)}`);
  if (me.welcomed !== false) redirect(back);
  const keys = await getApiKeys();

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 pt-3">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-[-0.04em]">
          Welcome<span className="font-serif font-normal text-accent italic">.</span>
        </h1>
        <p className="m-0 text-base text-pretty text-muted">
          A few things before you start, all optional. Each one says who sees it.
        </p>
      </div>
      <WelcomeForm
        me={me}
        back={back}
        hasKey={keys.length > 0}
        askHeardFrom={asksHeardFrom(me.createdAt, new Date())}
      />
    </div>
  );
}
