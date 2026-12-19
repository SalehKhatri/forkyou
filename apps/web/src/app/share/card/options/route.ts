import { cardInputFor, timeZone } from "@/lib/share-card-input.server";
import { cardChoices } from "@/lib/share-cards";

/**
 * `GET /share/card/options?tz=Europe/Berlin[&year=1]`: which share cards the signed-in user can
 * make right now, and each one's default caption (#122). It reads the same inputs as the image
 * (`cardInputFor`), so the dialog never offers a card the image refuses, or greys out one it would
 * draw. `year=1` reads the year too, which only the Longest day card needs.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const tz = timeZone(query.get("tz"));
  if (!tz) {
    return Response.json(
      { error: { code: "invalid_request", message: "Unknown time zone" } },
      { status: 400 },
    );
  }
  const loaded = await cardInputFor(tz, { year: query.get("year") === "1" });
  if ("error" in loaded) return loaded.error;
  return Response.json(
    { cards: cardChoices(loaded.input) },
    // The user's own numbers, and they change: never stored anywhere.
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
