"use client";

import { useEffect, useRef, useState } from "react";
import { pickActive } from "@/lib/active-section";
import { cx } from "@/lib/cx";

type Section = { id: string; label: string };

/**
 * A page's in-page menu. On wide screens it stays in view as you scroll and marks the section
 * you're reading (`aria-current`); on a phone it sits above the content and scrolls away, so it
 * never covers what you're reading.
 */
export function SectionNav({ sections, label }: { sections: Section[]; label: string }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const visible = useRef(new Set<string>());

  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const order = sections.map((s) => s.id);
    // A band across the upper middle of the screen: a section is "current" while it's there.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.current.add(entry.target.id);
          else visible.current.delete(entry.target.id);
        }
        setActive((previous) => pickActive(order, visible.current, previous));
      },
      { rootMargin: "-20% 0px -55% 0px" },
    );
    for (const id of order) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label={label}
      className="flex max-w-56 flex-1 basis-48 flex-col gap-1 md:sticky md:top-6"
    >
      {sections.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={active === s.id ? "true" : undefined}
          onClick={() => setActive(s.id)}
          className={cx(
            "flex min-h-10 items-center rounded-[10px] px-3 text-[15px] hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            active === s.id ? "bg-accent-soft font-semibold text-accent" : "font-medium text-muted",
          )}
        >
          {s.label}
        </a>
      ))}
    </nav>
  );
}
