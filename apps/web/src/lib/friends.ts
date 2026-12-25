import type { FriendStatus } from "@forkyou/shared";
import type { EmberLine } from "./ember";

type Status = FriendStatus["status"];

/** Where you stand with `username`, in a sentence, for screen readers after each step. */
export function friendStatusLine(username: string, status: Status): string {
  switch (status) {
    case "none":
      return `No request between you and ${username} now.`;
    case "outgoing":
      return `Request sent to ${username}.`;
    case "incoming":
      return `${username} asked to be your friend.`;
    case "friends":
      return `You and ${username} are friends.`;
    case "blocked":
      return `You blocked ${username}.`;
    case "blocked_you":
      return `${username} has blocked you.`;
    case "self":
      return "This is you.";
  }
}

/**
 * The pill already says the profile is private, so she gives the next step. Not on your own page,
 * where the notice says it all.
 */
export function privateProfileLine(
  username: string,
  status: Exclude<Status, "self"> | "signed-out",
): EmberLine {
  switch (status) {
    case "signed-out":
      return { mood: "happy", text: `Sign in and add ${username} to see their boards and streak.` };
    case "none":
      return { mood: "happy", text: `Friends see ${username}'s boards, streak and badges.` };
    case "outgoing":
      return { mood: "focus", text: `Sent. Once ${username} says yes, you'll see their profile.` };
    case "incoming":
      return { mood: "happy", text: `${username} asked to be your friend. Say yes?` };
    case "friends":
      return { mood: "party", text: `You and ${username} are friends.` };
    case "blocked":
      return { mood: "sad", text: `You blocked ${username}.` };
    case "blocked_you":
      return { mood: "sad", text: `${username} has blocked you.` };
  }
}
