import Link from "next/link";
import { Pill } from "../ui";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "3 friends" in your profile's header, leading to the Friends page (ADR 0029, decision 16). */
export function FriendsLink({ friends, asking }: { friends: number; asking: number }) {
  return (
    <Link
      href="/friends"
      aria-label={
        asking > 0
          ? `${plural(friends, "friend")}, ${plural(asking, "request")} for you`
          : plural(friends, "friend")
      }
      className="tap inline-flex items-center gap-1.5 rounded-lg font-semibold text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {plural(friends, "friend")}
      {asking > 0 && (
        <Pill tone="win" className="h-5! min-w-5 justify-center px-1.5! tabular-nums">
          {asking}
        </Pill>
      )}
    </Link>
  );
}
