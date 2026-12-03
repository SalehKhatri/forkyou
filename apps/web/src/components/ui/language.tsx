import { cx } from "@/lib/cx";
import { languageLogo, languageName, topLanguages } from "@/lib/languages";

type LogoProps = {
  language: string | null | undefined;
  /** Width and height in pixels. */
  size?: number;
  /** On a dark LED panel, so the neutral icon uses the panel's text colour. */
  onDark?: boolean;
  /**
   * Leave it false when the language's name is written next to the logo, so screen readers
   * don't hear it twice. Set it when the logo stands alone.
   */
  labelled?: boolean;
  className?: string;
};

/**
 * A language's official logo (docs/brand.md → Motifs), or a neutral code icon for languages
 * without one. Logos are never recoloured. Mostly black ones are inverted wherever the surface is
 * dark (dark mode and LED panels), through the `logo-dark` utility in globals.css.
 */
export function LanguageLogo({
  language,
  size = 22,
  onDark = false,
  labelled = false,
  className,
}: LogoProps) {
  const logo = languageLogo(language);
  const label = labelled ? languageName(language) : undefined;
  if (!logo) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        className={cx("shrink-0 text-muted", onDark && "text-led-fg/70", className)}
      >
        <path
          d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: small static SVGs; next/image adds nothing here
    <img
      src={logo.src}
      alt={label ?? ""}
      width={size}
      height={size}
      className={cx("shrink-0", logo.dark && "logo-dark", className)}
    />
  );
}

/** The top four languages as logos, then "+3" for the rest. Each logo is named for screen readers. */
export function LanguageLogos({
  languages,
  max = 4,
  size = 22,
  onDark = false,
  className,
}: {
  languages: string[];
  max?: number;
  size?: number;
  onDark?: boolean;
  className?: string;
}) {
  const { shown, more } = topLanguages(languages, max);
  if (shown.length === 0) return null;
  return (
    <ul className={cx("m-0 flex list-none items-center gap-1.5 p-0", className)}>
      {shown.map((language) => (
        <li key={language} className="flex">
          <LanguageLogo language={language} size={size} onDark={onDark} labelled />
        </li>
      ))}
      {more > 0 && (
        <li
          aria-label={`and ${more} more`}
          className={cx("text-[13px] font-semibold", onDark ? "text-led-fg/70" : "text-muted")}
        >
          +{more}
        </li>
      )}
    </ul>
  );
}
