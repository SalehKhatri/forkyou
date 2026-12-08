/* The share card as next/og draws it (ADR 0010, docs/brand.md → Share cards). Satori supports
 * only flexbox and inline styles, and no CSS variables, so the brand's tokens are written out per
 * style below. Keep them in step with globals.css. Every size is a share of the card's width, as on
 * the Share design, so one layout fits all three sizes. */
/** biome-ignore-all lint/performance/noImgElement: next/og draws only plain <img>, never next/image. */
import { type CardContent, type CardSize, type CardStyle, LIGHTS } from "@/lib/share-cards";

/** Satori rejects style properties set to undefined, so optional ones are dropped. */
const sx = (style: Record<string, string | number | undefined>) =>
  Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined));

/**
 * A soft glow from one corner. It fades to the same colour at zero opacity, not `transparent`,
 * which Satori blends as transparent black and leaves a dark fringe.
 */
const glow = (at: string, [r, g, b, a]: [number, number, number, number], stop: number) =>
  `radial-gradient(${at}, rgba(${r},${g},${b},${a}), rgba(${r},${g},${b},0) ${stop}%)`;

/**
 * The LED dot matrix as one SVG pattern laid over the card. Drawn as a CSS gradient tiled every
 * 7 px it took about 0.9 s per card; a pattern is filled natively in a few milliseconds.
 */
const dotMatrix = (width: number, height: number) =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><pattern id="d" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.1" fill="rgb(148,163,184)" fill-opacity="0.12"/></pattern></defs><rect width="100%" height="100%" fill="url(#d)"/></svg>`,
  ).toString("base64")}`;

/** The design's measurements per size, in hundredths of the card's width. */
const SCALE: Record<
  CardSize,
  {
    pad: number;
    big: number;
    lab: number;
    sub: number;
    txt: number;
    em: number;
    gap: number;
    rows: number;
  }
> = {
  square: { pad: 6, big: 13.5, lab: 3.3, sub: 3.4, txt: 3, em: 10, gap: 3, rows: 0.9 },
  story: { pad: 8, big: 20, lab: 4.4, sub: 4.2, txt: 3.8, em: 16, gap: 7, rows: 1.6 },
  wide: { pad: 4.6, big: 10.5, lab: 2.2, sub: 2.2, txt: 1.9, em: 6.5, gap: 2.6, rows: 1 },
};

type Palette = {
  bg: string;
  backgroundImage: string;
  /** The LED panel's dot matrix (led-matrix in globals.css), on Scoreboard only. */
  dots?: boolean;
  fg: string;
  muted: string;
  soft: string;
  hi: string;
  glow: string | undefined;
  bigFont: string;
  labelFont: string;
  off: string;
  on: string;
  best: string;
  lightGlow: string | undefined;
  chip: string;
  chipLine: string;
  bar: string;
  url: string;
  urlBg: string;
  mark: string;
  you: string;
  meBg: string;
};

/** The three styles: Scoreboard is the LED panel, the only one with the pixel font. */
function palette(style: CardStyle, amber: boolean): Palette {
  if (style === "daylight") {
    return {
      bg: "#f6f8f9",
      backgroundImage: glow(
        "110% 70% at 100% 0%",
        amber ? [251, 191, 36, 0.28] : [34, 211, 238, 0.18],
        60,
      ),
      fg: "#0c1116",
      muted: "#56616b",
      soft: "#36414b",
      hi: amber ? "#b45309" : "#0e7490",
      glow: undefined,
      bigFont: "Bricolage Grotesque",
      labelFont: "Geist Mono",
      off: "#e1e6ea",
      on: "#0e7490",
      best: "#f59e0b",
      lightGlow: undefined,
      chip: "#ffffff",
      chipLine: "#e1e6ea",
      bar: "#e1e6ea",
      url: "#0e7490",
      urlBg: "#e6f7fa",
      mark: "#0c1116",
      you: "#0e7490",
      meBg: "rgba(34,211,238,0.14)",
    };
  }
  if (style === "ember") {
    return {
      bg: "#fbbf24",
      backgroundImage: `${glow("90% 60% at 0% 100%", [245, 158, 11, 0.9], 70)}, ${glow("70% 50% at 100% 0%", [254, 243, 199, 0.9], 70)}`,
      fg: "#0c1116",
      muted: "#5b3d06",
      soft: "#3a2804",
      hi: "#0c1116",
      glow: undefined,
      bigFont: "Bricolage Grotesque",
      labelFont: "Geist Mono",
      off: "rgba(12,17,22,0.14)",
      on: "#0c1116",
      best: "#ffffff",
      lightGlow: undefined,
      chip: "rgba(255,255,255,0.55)",
      chipLine: "rgba(12,17,22,0.15)",
      bar: "rgba(12,17,22,0.12)",
      url: "#0c1116",
      urlBg: "#ffffff",
      mark: "#0c1116",
      you: "#0c1116",
      meBg: "#ffffff",
    };
  }
  return {
    bg: "#070a0d",
    backgroundImage: glow(
      "120% 70% at 0% 0%",
      amber ? [251, 191, 36, 0.18] : [34, 211, 238, 0.16],
      60,
    ),
    dots: true,
    fg: "#e8eef2",
    muted: "#92a1ad",
    soft: "#cdd6dd",
    hi: amber ? "#fbbf24" : "#22d3ee",
    glow: amber ? "rgba(251,191,36,0.5)" : "rgba(34,211,238,0.55)",
    bigFont: "Geist Pixel",
    labelFont: "Geist Pixel",
    off: "#172028",
    on: "#22d3ee",
    best: "#fbbf24",
    lightGlow: "rgba(34,211,238,0.6)",
    chip: "rgba(255,255,255,0.07)",
    chipLine: "rgba(255,255,255,0.12)",
    bar: "rgba(255,255,255,0.06)",
    url: "#22d3ee",
    urlBg: "rgba(34,211,238,0.12)",
    mark: "#ffffff",
    you: "#22d3ee",
    meBg: "rgba(34,211,238,0.14)",
  };
}

/** Everything the card draws that isn't content: artwork as data URLs, already loaded. */
export type CardArt = {
  logo: string | null;
  ember: string | null;
  flame: string | null;
  flameGhost: string | null;
  /** By language id: its logo, and whether it's mostly black (it gets a light tile on dark). */
  languages: Record<string, { src: string; dark: boolean; name: string } | undefined>;
};

export type CardProps = {
  content: CardContent;
  size: CardSize;
  style: CardStyle;
  /** Name and picture, unless the user switched them off. */
  who: { username: string; avatarUrl: string | null } | null;
  showLanguages: boolean;
  art: CardArt;
};

export function ShareCard({ content, size, style, who, showLanguages, art }: CardProps) {
  const width = size === "wide" ? 1200 : 1080;
  const height = size === "square" ? 1080 : size === "story" ? 1920 : 630;
  const u = width / 100;
  const s = SCALE[size];
  const p = palette(style, content.tone === "amber");
  const txt = s.txt * u;
  // The detail's width: the whole card, or the right half of a wide one.
  const detailWidth = size === "wide" ? (width - 2 * s.pad * u - 5 * u) / 2 : width - 2 * s.pad * u;

  const hero = (
    <div
      style={sx({
        display: "flex",
        flexDirection: "column",
        gap: u,
        flex: size === "wide" ? 1 : undefined,
        justifyContent: "center",
      })}
    >
      <span
        style={sx({
          fontFamily: p.labelFont,
          fontSize: s.lab * u,
          letterSpacing: "0.06em",
          color: p.muted,
        })}
      >
        {content.label}
      </span>
      <span
        style={sx({
          fontFamily: p.bigFont,
          fontSize: s.big * u,
          fontWeight: style === "scoreboard" ? 400 : 800,
          letterSpacing: style === "scoreboard" ? undefined : "-0.04em",
          lineHeight: 0.95,
          color: p.hi,
          textShadow: p.glow ? `0 0 ${3 * u}px ${p.glow}` : undefined,
        })}
      >
        {content.big}
      </span>
      <span style={sx({ fontSize: s.sub * u, color: p.soft, lineHeight: 1.35 })}>
        {content.sub}
      </span>
      {size === "wide" && content.detail.kind === "week" && (
        <WeekChips
          detail={content.detail}
          p={p}
          u={u}
          txt={txt}
          art={art}
          showLanguages={showLanguages}
        />
      )}
    </div>
  );

  const detail = (
    <div
      style={sx({
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: s.rows * u,
        flex: size === "wide" ? 1 : undefined,
        width: detailWidth,
        overflow: "hidden",
      })}
    >
      <Detail
        content={content}
        p={p}
        u={u}
        txt={txt}
        width={detailWidth}
        size={size}
        art={art}
        showLanguages={showLanguages}
      />
    </div>
  );

  return (
    <div
      style={sx({
        width,
        height,
        display: "flex",
        flexDirection: "column",
        padding: s.pad * u,
        gap: s.gap * u,
        backgroundColor: p.bg,
        backgroundImage: p.backgroundImage,
        position: "relative",
        color: p.fg,
        fontFamily: "Geist",
        fontSize: txt,
      })}
    >
      {p.dots && (
        <img
          src={dotMatrix(width, height)}
          width={width}
          height={height}
          alt=""
          style={sx({ position: "absolute", top: 0, left: 0 })}
        />
      )}
      {/* The mark and wordmark, and who it is unless they said not to. */}
      <div style={sx({ display: "flex", alignItems: "center", justifyContent: "space-between" })}>
        <div style={sx({ display: "flex", alignItems: "center", gap: 1.2 * u })}>
          {art.logo && <img src={art.logo} width={1.9 * txt} height={1.9 * txt} alt="" />}
          <span
            style={sx({
              display: "flex",
              fontFamily: "Bricolage Grotesque",
              fontWeight: 800,
              fontSize: 1.35 * txt,
              letterSpacing: "-0.03em",
              color: p.mark,
            })}
          >
            fork
            <span
              style={sx({
                fontFamily: "Instrument Serif",
                fontStyle: "italic",
                fontWeight: 400,
                color: p.you,
              })}
            >
              you
            </span>
          </span>
        </div>
        {who && (
          <div style={sx({ display: "flex", alignItems: "center", gap: 1.6 * u, fontWeight: 600 })}>
            {who.avatarUrl ? (
              <img
                src={who.avatarUrl}
                width={(size === "wide" ? 3.6 : 6) * u}
                height={(size === "wide" ? 3.6 : 6) * u}
                alt=""
                style={sx({
                  borderRadius: 999,
                  border: `${(size === "wide" ? 0.35 : 0.5) * u}px solid #ffffff`,
                })}
              />
            ) : null}
            @{who.username}
          </div>
        )}
      </div>

      {/* Plain siblings, never a fragment: Satori lays a fragment out as a row of its own. */}
      {size === "wide" && (
        <div style={sx({ display: "flex", flex: 1, gap: 5 * u, minHeight: 0 })}>
          {hero}
          {detail}
        </div>
      )}
      {size === "story" && <div style={sx({ display: "flex", flex: 1 })} />}
      {size !== "wide" && hero}
      {size !== "wide" && (
        <div
          style={sx({
            display: "flex",
            flex: size === "square" ? 1 : undefined,
            alignItems: "center",
          })}
        >
          {detail}
        </div>
      )}
      {size === "story" && <div style={sx({ display: "flex", flex: 1 })} />}

      {/* The footer is never cropped or covered (docs/brand.md). */}
      <div style={sx({ display: "flex", alignItems: "center", gap: 1.6 * u, color: p.muted })}>
        <span>Track yours at</span>
        <span
          style={sx({
            display: "flex",
            padding: size === "wide" ? `${0.7 * u}px ${1.5 * u}px` : `${u}px ${2.2 * u}px`,
            borderRadius: 999,
            backgroundColor: p.urlBg,
            color: p.url,
            fontFamily: "Geist Mono",
            fontWeight: 500,
            fontSize: 1.25 * txt,
          })}
        >
          forkyou.dev
        </span>
        {art.ember && (
          <img
            src={art.ember}
            width={s.em * u}
            height={s.em * u}
            alt=""
            style={sx({ marginLeft: "auto", transform: "rotate(8deg)" })}
          />
        )}
      </div>
    </div>
  );
}

type DetailProps = {
  content: CardContent;
  p: Palette;
  u: number;
  txt: number;
  width: number;
  size: CardSize;
  art: CardArt;
  showLanguages: boolean;
};

function Detail({ content, p, u, txt, width, size, art, showLanguages }: DetailProps) {
  const { detail } = content;
  const column = sx({ display: "flex", flexDirection: "column", gap: SCALE[size].rows * u });
  if (detail.kind === "week") {
    return (
      <div style={column}>
        {detail.days.map((d) => (
          <Lights
            key={d.label}
            label={d.label}
            time={d.time}
            lit={d.lit}
            best={d.best}
            p={p}
            u={u}
            txt={txt}
            width={width}
            size={size}
          />
        ))}
        {size !== "wide" && (
          <WeekChips
            detail={detail}
            p={p}
            u={u}
            txt={txt}
            art={art}
            showLanguages={showLanguages}
          />
        )}
      </div>
    );
  }
  if (detail.kind === "rank") {
    // Blank bars for the people around you: never their names or times.
    const bar = size === "wide" ? 2.1 * u : 3.4 * u;
    const widths = [100, 92, 84].slice(3 - detail.above);
    const below = [70, 64, 58].slice(0, detail.below);
    return (
      <div style={sx({ display: "flex", flexDirection: "column", gap: 0.9 * u })}>
        {widths.map((w) => (
          <div
            key={`a${w}`}
            style={sx({
              display: "flex",
              width: `${w}%`,
              height: bar,
              borderRadius: u,
              backgroundColor: p.bar,
            })}
          />
        ))}
        <div
          style={sx({
            display: "flex",
            width: "76%",
            height: size === "wide" ? 3.2 * u : 5 * u,
            padding: `0 ${2 * u}px`,
            alignItems: "center",
            justifyContent: "space-between",
            borderRadius: u,
            backgroundColor: p.meBg,
            border: `${0.4 * u}px solid ${p.you}`,
            boxShadow: p.glow ? `0 0 ${3 * u}px ${p.glow}` : undefined,
            fontWeight: 700,
            color: p.fg,
          })}
        >
          <span>{`#${detail.rank} · YOU`}</span>
          <span style={sx({ fontFamily: p.labelFont })}>{detail.time}</span>
        </div>
        {below.map((w) => (
          <div
            key={`b${w}`}
            style={sx({
              display: "flex",
              width: `${w}%`,
              height: bar,
              borderRadius: u,
              backgroundColor: p.bar,
            })}
          />
        ))}
      </div>
    );
  }
  if (detail.kind === "streak") {
    // Today's run, then a faded run to the record; at most 30 flames, as on the profile.
    const shown = Math.min(detail.record, 30);
    const lit = Math.min(detail.current, shown);
    const gap = (size === "wide" ? 0.8 : 1.2) * u;
    const flame = (width - 9 * gap) / 10;
    const left = detail.record - detail.current;
    return (
      <div style={column}>
        <div style={sx({ display: "flex", flexWrap: "wrap", gap })}>
          {Array.from({ length: shown }, (_, i) => {
            const src = i < lit ? art.flame : art.flameGhost;
            return src ? (
              <img
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed run on a static image
                key={i}
                src={src}
                width={flame}
                height={flame}
                alt=""
                style={sx({ opacity: i < lit ? 1 : 0.35 })}
              />
            ) : null;
          })}
        </div>
        <div style={sx({ display: "flex", flexWrap: "wrap", gap: 1.4 * u, marginTop: u })}>
          <Chip p={p} u={u} txt={txt}>{`Record: ${detail.record} days`}</Chip>
          <Chip p={p} u={u} txt={txt}>
            {left > 0 ? `${left} more to pass it` : "Your longest yet"}
          </Chip>
        </div>
      </div>
    );
  }
  return (
    <div style={column}>
      <Lights
        label={detail.day.label}
        time={detail.day.time}
        lit={detail.day.lit}
        best
        p={p}
        u={u}
        txt={txt}
        width={width}
        size={size}
      />
      <div style={sx({ display: "flex", opacity: 0.6 })}>
        <Lights
          label={detail.average.label}
          time={detail.average.time}
          lit={detail.average.lit}
          best={false}
          p={p}
          u={u}
          txt={txt}
          width={width}
          size={size}
        />
      </div>
      <span style={sx({ fontSize: txt, color: p.muted })}>Each light is 30 minutes.</span>
    </div>
  );
}

/** The week's streak and top languages. On a wide card they sit under the line, where there's room. */
function WeekChips({
  detail,
  p,
  u,
  txt,
  art,
  showLanguages,
}: {
  detail: Extract<CardContent["detail"], { kind: "week" }>;
  p: Palette;
  u: number;
  txt: number;
  art: CardArt;
  showLanguages: boolean;
}) {
  return (
    <div style={sx({ display: "flex", flexWrap: "wrap", gap: 1.4 * u, marginTop: 0.6 * u })}>
      {detail.streak > 0 && (
        <Chip p={p} u={u} txt={txt}>
          {art.flame && <img src={art.flame} width={1.3 * txt} height={1.3 * txt} alt="" />}
          {`${detail.streak}-day streak`}
        </Chip>
      )}
      {showLanguages &&
        detail.languages.map((id) => {
          const lang = art.languages[id];
          return (
            <Chip key={id} p={p} u={u} txt={txt}>
              {lang && (
                <Logo
                  src={lang.src}
                  dark={lang.dark}
                  onDark={p.bg === "#070a0d"}
                  size={1.25 * txt}
                />
              )}
              {lang?.name ?? id}
            </Chip>
          );
        })}
    </div>
  );
}

/** A day's row: its name, 16 lights of 30 minutes and its time. The best day is amber. */
function Lights({
  label,
  time,
  lit,
  best,
  p,
  u,
  txt,
  width,
  size,
}: {
  label: string;
  time: string;
  lit: number;
  best: boolean;
  p: Palette;
  u: number;
  txt: number;
  width: number;
  size: CardSize;
}) {
  const gap = (size === "wide" ? 0.35 : 0.6) * u;
  const labelWidth = 2.6 * txt;
  const timeWidth = 4.6 * txt;
  const light = (width - labelWidth - timeWidth - (LIGHTS + 1) * gap) / LIGHTS;
  const color = best ? p.best : p.on;
  return (
    <div style={sx({ display: "flex", alignItems: "center", gap, width })}>
      <span
        style={sx({ display: "flex", width: labelWidth, fontFamily: p.labelFont, color: p.muted })}
      >
        {label}
      </span>
      {Array.from({ length: LIGHTS }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: 16 fixed lights on a static image
          key={i}
          style={sx({
            display: "flex",
            width: light,
            height: light,
            borderRadius: light * 0.22,
            backgroundColor: i < lit ? color : p.off,
            boxShadow:
              i < lit && p.lightGlow
                ? `0 0 ${u}px ${best ? "rgba(251,191,36,0.6)" : p.lightGlow}`
                : undefined,
            border:
              i < lit && best && p.best === "#ffffff" ? `${0.3 * u}px solid #0c1116` : undefined,
          })}
        />
      ))}
      <span
        style={sx({
          display: "flex",
          width: timeWidth,
          justifyContent: "flex-end",
          fontFamily: p.labelFont,
          color: best ? p.best : p.soft,
        })}
      >
        {time}
      </span>
    </div>
  );
}

function Chip({
  p,
  u,
  txt,
  children,
}: {
  p: Palette;
  u: number;
  txt: number;
  children: React.ReactNode;
}) {
  return (
    <div
      style={sx({
        display: "flex",
        alignItems: "center",
        gap: u,
        padding: `${0.9 * u}px ${1.8 * u}px`,
        borderRadius: 999,
        backgroundColor: p.chip,
        border: `1px solid ${p.chipLine}`,
        fontSize: txt,
      })}
    >
      {children}
    </div>
  );
}

/** A language logo. Satori can't invert images, so a mostly-black logo sits on a light tile on dark. */
function Logo({
  src,
  dark,
  onDark,
  size,
}: {
  src: string;
  dark: boolean;
  onDark: boolean;
  size: number;
}) {
  if (dark && onDark) {
    return (
      <div
        style={sx({
          display: "flex",
          padding: size * 0.12,
          borderRadius: size * 0.25,
          backgroundColor: "#e8eef2",
        })}
      >
        <img src={src} width={size * 0.76} height={size * 0.76} alt="" />
      </div>
    );
  }
  return <img src={src} width={size} height={size} alt="" />;
}
