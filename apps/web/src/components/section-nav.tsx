"use client";

import { useEffect, useRef, useState } from "react";
import { pickActive } from "@/lib/active-section";
import { cx } from "@/lib/cx";

type Section = { id: string; label: string };

/**
 * On wide screens it stays in view and marks the section you're reading; on a phone it sits above
 * the content and scrolls away, so it never covers what you're reading.
 */
export function SectionNav({ sections, label }: { sections: Section[]; label: string }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const visible = useRef(new Set<string>());
  // A clicked section stays marked until you scroll yourself: its scroll passes other sections, and
  // a short last one may never reach the reading band.
  const clicked = useRef<string | null>(null);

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
        if (!clicked.current) setActive((previous) => pickActive(order, visible.current, previous));
      },
      { rootMargin: "-20% 0px -55% 0px" },
    );
    for (const id of order) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  useEffect(() => {
    const release = () => {
      clicked.current = null;
    };
    // pointerdown covers the scrollbar; a click on this menu sets the hold again right after.
    const events = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    for (const e of events) window.addEventListener(e, release, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, release);
    };
  }, []);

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
          onClick={() => {
            setActive(s.id);
            clicked.current = s.id;
          }}
          className={cx(
            "tap flex min-h-10 items-center rounded-[10px] px-3 text-[15px] hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            active === s.id ? "bg-accent-soft font-semibold text-accent" : "font-medium text-muted",
          )}
        >
          {s.label}
        </a>
      ))}
    </nav>
  );
}
