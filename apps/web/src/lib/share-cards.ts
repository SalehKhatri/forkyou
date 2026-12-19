import {
  BADGES,
  isBadgeId,
  type LeaderboardEntry,
  type StatsResponse,
  type StatsWithoutStreak,
} from "@forkyou/shared";

/**
 * What each share card says (ADR 0010, docs/brand.md → Share cards), from the user's own stats
 * and their entry on this week's board. Pure, so every card is tested without rendering, and so
 * the image route can't put anything on a card that isn't here. Cards never carry project names,
 * or anyone but the user.
 */

export const CARD_KINDS = ["week", "rank", "streak", "best"] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export const CARD_SIZES = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
  wide: { width: 1200, height: 630 },
} as const;
export type CardSize = keyof typeof CARD_SIZES;

export const CARD_STYLES = ["scoreboard", "daylight", "ember"] as const;
export type CardStyle = (typeof CARD_STYLES)[number];

/**
 * A time as the cards print it: minutes padded like a clock ("18h 02m", "45m"), so figures line up
 * on the board-style rows. Upper-cased on the image.
 */
export function cardTime(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/** One light is 30 minutes; 16 fill 8 hours, as on the profile (docs/brand.md). */
export const LIGHT_SECONDS = 30 * 60;
export const LIGHTS = 16;

/** How many of a row's 16 lights a day lights. Any time at all lights one. */
export const lit = (seconds: number) =>
  seconds <= 0 ? 0 : Math.min(LIGHTS, Math.max(1, Math.round(seconds / LIGHT_SECONDS)));

export type LightRow = { label: string; time: string; lit: number; best: boolean; today: boolean };

export type CardDetail =
  | { kind: "week"; days: LightRow[]; streak: number; languages: string[] }
  | { kind: "rank"; rank: number; time: string; above: number; below: number }
  | { kind: "streak"; current: number; record: number }
  | { kind: "best"; day: LightRow; average: LightRow };

export type CardContent = {
  kind: CardKind;
  label: string;
  big: string;
  sub: string;
  /** Streaks and longest days glow amber; time and rank glow the accent. */
  tone: "accent" | "amber";
  /** Ember's mood in the footer: shades for a week or a rank, party for a streak or a best day. */
  mood: "shades" | "party";
  detail: CardDetail;
  /** The text to post with it; editable in the dialog, never on the image. */
  caption: string;
};

export type CardInput = {
  /** `/v1/me/stats?range=7d`, in the user's time zone. */
  week: StatsResponse;
  /** `/v1/me/stats?range=365d`, for the longest day; only the Longest day card needs it. */
  year?: StatsWithoutStreak;
  /** The user's entry on this week's board, or null when they're not on it. */
  entry: LeaderboardEntry | null;
};

const short = (day: string, style: "weekday" | "long") => {
  const date = new Date(`${day}T12:00:00Z`);
  return style === "weekday"
    ? date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }).toUpperCase()
    : date.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
};

const SITE = "forkyou.dev";

/**
 * Which cards a user can make now. Rank needs a place on this week's board (the top 100, and
 * not hidden by staff, who leave the board); Streak needs a streak; Longest day needs a day.
 */
export function availableCards(input: CardInput): CardKind[] {
  return CARD_KINDS.filter((kind) => {
    if (kind === "rank") return input.entry !== null;
    if (kind === "streak") return input.week.streak.current > 0;
    if (kind === "best") return (input.year ?? input.week).highlights.bestDay !== null;
    return true;
  });
}

/** The card's content, or null when the user can't make that card (see `availableCards`). */
export function cardContent(kind: CardKind, input: CardInput): CardContent | null {
  if (!availableCards(input).includes(kind)) return null;
  const { week, entry } = input;
  const total = cardTime(week.totalSeconds);
  const rankLine = entry ? `#${entry.rank} on the board this week` : "My last 7 days";

  switch (kind) {
    case "week": {
      const best = week.highlights.bestDay?.day;
      const today = week.days.at(-1)?.day;
      return {
        kind,
        label: "MY WEEK IN THE EDITOR",
        big: total.toUpperCase(),
        sub: rankLine,
        tone: "accent",
        mood: "shades",
        detail: {
          kind,
          days: week.days.map((d) => ({
            label: short(d.day, "weekday"),
            time: cardTime(d.seconds).toUpperCase(),
            lit: lit(d.seconds),
            best: d.day === best && d.seconds > 0,
            today: d.day === today,
          })),
          streak: week.streak.current,
          languages: week.languages.slice(0, 3).map((l) => l.language),
        },
        caption: entry
          ? `${total} of coding this week, #${entry.rank} on ForkYou. ${SITE}`
          : `${total} of coding this week on ForkYou. ${SITE}`,
      };
    }
    case "rank": {
      if (!entry) return null;
      return {
        kind,
        label: "THIS WEEK ON THE BOARD",
        big: `#${entry.rank}`,
        sub: `${cardTime(entry.totalSeconds)} in the last 7 days`,
        tone: "accent",
        mood: "shades",
        // The rows around yours are blank bars: never anyone else's name or time.
        detail: {
          kind,
          rank: entry.rank,
          time: cardTime(entry.totalSeconds).toUpperCase(),
          above: Math.min(2, entry.rank - 1),
          below: 2,
        },
        caption: `#${entry.rank} on the ForkYou board this week. ${SITE}`,
      };
    }
    case "streak": {
      const { current, longest } = week.streak;
      const today = week.days.at(-1)?.day ?? "";
      const since = new Date(`${today}T12:00:00Z`);
      since.setUTCDate(since.getUTCDate() - (current - 1));
      const sinceLabel = since.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
      return {
        kind,
        label: "CODING STREAK",
        big: `${current} ${current === 1 ? "DAY" : "DAYS"}`,
        sub: current === 1 ? "Coded today" : `Coded every day since ${sinceLabel}`,
        tone: "amber",
        mood: "party",
        detail: { kind, current, record: Math.max(longest, current) },
        caption: `${current} ${current === 1 ? "day" : "days in a row"} in the editor. ${SITE}`,
      };
    }
    case "best": {
      const year = input.year ?? week;
      const best = year.highlights.bestDay;
      if (!best) return null;
      const average = year.highlights.dailyAverageSeconds;
      const times = average > 0 ? best.seconds / average : 0;
      const weekday = short(best.day, "long").split(" ")[0] ?? "";
      return {
        kind,
        label: "LONGEST DAY THIS YEAR",
        big: cardTime(best.seconds).toUpperCase(),
        sub:
          times >= 1.1
            ? `${short(best.day, "long")} · ${times.toFixed(1)}× my daily average`
            : short(best.day, "long"),
        tone: "amber",
        mood: "party",
        detail: {
          kind,
          day: {
            label: short(best.day, "weekday"),
            time: cardTime(best.seconds).toUpperCase(),
            lit: lit(best.seconds),
            best: true,
            today: false,
          },
          average: {
            label: "AVG",
            time: cardTime(average).toUpperCase(),
            lit: lit(average),
            best: false,
            today: false,
          },
        },
        caption: `${cardTime(best.seconds)} in the editor on ${weekday.replace(",", "")}, my longest day this year. ${SITE}`,
      };
    }
  }
}

export type CardOptions = {
  card: CardKind;
  size: CardSize;
  style: CardStyle;
  /** Your name and picture on the card. */
  who: boolean;
  /** Your top languages on the This week card. */
  languages: boolean;
  tz: string;
};

/** The image route's URL for these options (`/share/card`, ADR 0010). */
export function cardUrl(o: CardOptions): string {
  const query = new URLSearchParams({
    card: o.card,
    size: o.size,
    style: o.style,
    who: o.who ? "1" : "0",
    langs: o.languages ? "1" : "0",
    tz: o.tz,
  });
  return `/share/card?${query}`;
}

/** A card the share dialog lists: whether it can be made now, and the caption it starts with. */
export type CardChoice = { kind: CardKind; available: boolean; caption: string | null };

/**
 * Every card, with whether it can be made from `input` and its default caption. `/share/card/options`
 * answers this from the same inputs the image is drawn from, so the dialog and the image agree.
 */
export function cardChoices(input: CardInput): CardChoice[] {
  return CARD_KINDS.map((kind) => {
    const content = cardContent(kind, input);
    return { kind, available: content !== null, caption: content?.caption ?? null };
  });
}

/** `/share/card/options?tz=…`, with `&year=1` when the Longest day card needs the year. */
export function cardChoicesUrl(tz: string, year: boolean): string {
  const query = new URLSearchParams({ tz, ...(year ? { year: "1" } : {}) });
  return `/share/card/options?${query}`;
}

/** "forkyou-week-square.png". */
export const cardFileName = (o: Pick<CardOptions, "card" | "size">) =>
  `forkyou-${o.card}-${o.size}.png`;

/**
 * Links that open a new post with the caption filled in. None of these can take an image through
 * a link, so the user attaches the downloaded card (ADR 0010).
 */
export function captionLinks(caption: string): { name: string; href: string }[] {
  const text = encodeURIComponent(caption);
  return [
    { name: "X", href: `https://x.com/intent/post?text=${text}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/feed/?shareActive=true&text=${text}` },
    { name: "Bluesky", href: `https://bsky.app/intent/compose?text=${text}` },
  ];
}

const STREAK_BADGES = ["spark", "kindling", "bonfire", "centurion", "eternal"] as const;

export type ShareNudge = { card: CardKind; text: string; key: string };

/**
 * The moment worth posting, if there is one today (ADR 0010): a streak badge just earned (still
 * unseen, so it's shown once), or today being the longest day this year. `today` is the last day
 * of the 7-day stats, in the user's time zone. Null otherwise.
 */
export function shareNudge(input: {
  week: StatsResponse;
  year?: StatsWithoutStreak;
  unseen: { badge: string; tier: number }[];
}): ShareNudge | null {
  const today = input.week.days.at(-1);
  const streakBadge = input.unseen.find((u) =>
    (STREAK_BADGES as readonly string[]).includes(u.badge),
  );
  if (streakBadge && input.week.streak.current > 0) {
    const days = input.week.streak.current;
    return {
      card: "streak",
      text: `${isBadgeId(streakBadge.badge) ? BADGES[streakBadge.badge].name : "A streak badge"}, and ${days} days in a row.`,
      key: `streak:${streakBadge.badge}`,
    };
  }
  const best = input.year?.highlights.bestDay;
  if (today && best && best.day === today.day && best.seconds > 0) {
    return {
      card: "best",
      text: `${cardTime(best.seconds)}, your longest day this year.`,
      key: `best:${today.day}`,
    };
  }
  return null;
}

/**
 * Whether the year's stats are worth fetching for the longest-day nudge: only when today is the
 * best of the last 7 days, since the year's best can't be today otherwise.
 */
export const mayBeLongestDay = (week: StatsResponse) =>
  week.highlights.bestDay !== null && week.highlights.bestDay.day === week.days.at(-1)?.day;
