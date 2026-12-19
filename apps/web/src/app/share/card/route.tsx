import { ImageResponse } from "next/og";
import { type CardArt, ShareCard } from "@/components/share/share-card";
import { getLeaderboard, getMe, getMyStats } from "@/lib/api.server";
import { languageLogo, languageName } from "@/lib/languages";
import { cardFonts, publicSvg } from "@/lib/share-assets.server";
import {
  CARD_KINDS,
  CARD_SIZES,
  CARD_STYLES,
  type CardContent,
  type CardKind,
  type CardSize,
  type CardStyle,
  cardContent,
} from "@/lib/share-cards";

const pick = <T extends string>(value: string | null, allowed: readonly T[]): T | null =>
  value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;

/** A zone the browser can name, or null; Intl rejects anything else. */
function timeZone(value: string | null): string | null {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

async function art(content: CardContent): Promise<CardArt> {
  const ids = content.detail.kind === "week" ? content.detail.languages : [];
  const languages = Object.fromEntries(
    await Promise.all(
      ids.map(async (id) => {
        const logo = languageLogo(id);
        const src = logo ? await publicSvg(logo.src.slice(1)) : null;
        return [id, src ? { src, dark: logo?.dark ?? false, name: languageName(id) } : undefined];
      }),
    ),
  );
  const [logo, ember, flame, flameGhost] = await Promise.all([
    publicSvg("brand/logo.svg"),
    publicSvg(`brand/ember-${content.mood}.svg`),
    publicSvg("brand/streak-flame.svg"),
    publicSvg("brand/streak-flame-ghost.svg"),
  ]);
  return { logo, ember, flame, flameGhost, languages };
}

/**
 * `GET /share/card?card=week&size=square&style=scoreboard&who=1&langs=1&tz=Europe/Berlin`: one of
 * the signed-in user's share cards as a PNG (ADR 0010). Made from their own stats and their row on
 * this week's board, returned to them and never stored. A card they can't make (Rank off the
 * board, Streak without one) is a 404.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const kind = pick<CardKind>(query.get("card") ?? "week", CARD_KINDS);
  const size = pick<CardSize>(query.get("size") ?? "square", Object.keys(CARD_SIZES) as CardSize[]);
  const style = pick<CardStyle>(query.get("style") ?? "scoreboard", CARD_STYLES);
  const tz = timeZone(query.get("tz"));
  if (!kind || !size || !style || !tz) {
    return Response.json(
      { error: { code: "invalid_request", message: "Unknown card, size, style or time zone" } },
      { status: 400 },
    );
  }

  const me = await getMe();
  if (!me) {
    return Response.json(
      { error: { code: "unauthorized", message: "Sign in to make a card" } },
      { status: 401 },
    );
  }
  const [week, year, board] = await Promise.all([
    getMyStats("7d", tz),
    // Only its longest day is used; the streak comes from the week.
    kind === "best" ? getMyStats("365d", tz, { streak: false }) : Promise.resolve(undefined),
    getLeaderboard("week").catch(() => ({ entries: [] })),
  ]);
  if (!week) {
    return Response.json(
      { error: { code: "unavailable", message: "Your stats didn't load" } },
      { status: 502 },
    );
  }
  // Hidden accounts aren't on the board, so they get no Rank card (ADR 0010).
  const entry = me.leaderboardHidden
    ? null
    : (board.entries.find((e) => e.username === me.username) ?? null);
  const content = cardContent(kind, { week, year: year ?? undefined, entry });
  if (!content) {
    return Response.json(
      { error: { code: "not_found", message: "You can't make that card yet" } },
      { status: 404 },
    );
  }

  const { width, height } = CARD_SIZES[size];
  const [fonts, cardArt] = await Promise.all([cardFonts(), art(content)]);
  return new ImageResponse(
    <ShareCard
      content={content}
      size={size}
      style={style}
      who={query.get("who") === "0" ? null : { username: me.username, avatarUrl: me.avatarUrl }}
      showLanguages={query.get("langs") !== "0"}
      art={cardArt}
    />,
    {
      width,
      height,
      fonts,
      // The user's own numbers: never cached anywhere but their browser, and only briefly.
      headers: { "Cache-Control": "private, max-age=60" },
    },
  );
}
