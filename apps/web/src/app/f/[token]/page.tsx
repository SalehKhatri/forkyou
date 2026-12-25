import type { Metadata } from "next";
import { ButtonLink, Card } from "@/components/ui";

export const metadata: Metadata = { title: "Friend links are gone", robots: { index: false } };

/** Friend links are gone (ADR 0030): an old one's page points to the profile link instead. */
export default function OldFriendLinkPage() {
  return (
    <div className="mx-auto max-w-md pt-10">
      <Card className="flex flex-col items-center gap-4 p-7 text-center">
        {/* No line for her to say: Ember speaks only from someone's real numbers. */}
        {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
        <img
          src="/brand/ember-sad.svg"
          alt=""
          width={112}
          height={112}
          className="sticker ember-breathe -mt-10"
        />
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em] text-balance">
          Friend links are gone
        </h1>
        <p className="m-0 text-[15px] text-balance text-muted">
          Ask them for their profile link and add them from there.
        </p>
        <ButtonLink href="/leaderboard">See the board</ButtonLink>
      </Card>
    </div>
  );
}
