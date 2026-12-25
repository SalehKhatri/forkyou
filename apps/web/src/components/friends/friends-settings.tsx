import { ButtonLink, Card } from "../ui";

/** Settings' Friends section: everything about friends lives on their page (ADR 0029, decision 16). */
export function FriendsSettings() {
  return (
    <Card id="friends" aria-labelledby="friends-title" className="flex flex-col gap-3">
      <h2 id="friends-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
        Friends
      </h2>
      <p className="m-0 text-[15px] text-muted">
        Friends, requests and blocks have their own page.
      </p>
      <ButtonLink href="/friends" className="self-start">
        Open Friends
      </ButtonLink>
    </Card>
  );
}
