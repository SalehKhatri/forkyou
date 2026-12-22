import { cardInputFor, timeZone } from "@/lib/share-card-input.server";
import { cardChoices } from "@/lib/share-cards";

/**
 * `GET /share/card/options?tz=…[&year=1]`: your cards and captions (`year=1`: Longest day). The
 * image reads the same inputs, so they agree unless the board refreshes between the two requests.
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
