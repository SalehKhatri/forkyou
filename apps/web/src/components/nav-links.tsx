"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/cx";

export type NavLink = { href: string; label: string };

/** True when `pathname` is `href` or a page under it, so /dashboard/x still marks Profile. */
export function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The header's main links, with the current page marked for screen readers and by weight. */
export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <div className="flex items-center gap-5 text-[15px]">
      {links.map((link) => {
        const current = isCurrent(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={cx(
              "rounded-md hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
              current ? "font-semibold text-fg" : "text-muted",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </div>
  );
}
