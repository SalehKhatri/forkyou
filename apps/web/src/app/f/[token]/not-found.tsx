import { Ember } from "@/components/ember";
import { ButtonLink, Card } from "@/components/ui";

/**
 * One 404 for a link that never existed, was replaced or was turned off (ADR 0029): telling them
 * apart would show a stranger which links were real. A block shows on the link's own page instead.
 */
export default function FriendLinkNotFound() {
  return (
    <div className="mx-auto max-w-md pt-10">
      <Card className="flex flex-col items-center gap-4 p-7 text-center">
        <Ember
          size={88}
          label="Ember"
          lines={[{ mood: "sad", text: "This one's gone cold." }]}
          className="text-balance"
        />
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em] text-balance">
          This friend link doesn't work any more
        </h1>
        <p className="m-0 text-[15px] text-balance text-muted">Ask them for a new link.</p>
        <ButtonLink href="/leaderboard">See the board</ButtonLink>
      </Card>
    </div>
  );
}
