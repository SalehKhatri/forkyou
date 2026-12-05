import Link from "next/link";
import { getMe } from "@/lib/api.server";
import type { Theme } from "@/lib/theme";
import { AccountMenu } from "./account-menu";
import { type NavLink, NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";
import { ButtonLink } from "./ui";

export async function SiteHeader({ theme }: { theme: Theme }) {
  const me = await getMe();
  const links: NavLink[] = [{ href: "/leaderboard", label: "Leaderboard" }];
  if (me) links.push({ href: "/dashboard", label: "Profile" });
  // Only staff see the link; everyone else gets a 404 at /admin, not a hint it exists.
  if (me?.staffRole) links.push({ href: "/admin", label: "Staff" });

  return (
    <header className="border-b border-border">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-300 flex-wrap items-center gap-x-7 gap-y-3 px-6 py-3.5"
      >
        <Link
          href="/"
          aria-label="ForkYou home"
          className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          {/* biome-ignore lint/performance/noImgElement: the logo is a small SVG */}
          <img src="/brand/logo.svg" alt="" width={34} height={34} />
          <span className="font-display text-[26px] font-extrabold tracking-[-0.04em]">
            fork
            <span className="font-serif text-[28px] font-normal tracking-[-0.01em] text-accent italic">
              you
            </span>
          </span>
        </Link>
        <NavLinks links={links} />
        <div className="ml-auto flex items-center gap-2.5">
          <ThemeToggle initial={theme} />
          {me ? (
            <AccountMenu username={me.username} name={me.name} avatarUrl={me.avatarUrl} />
          ) : (
            <ButtonLink href="/login" variant="primary" size="sm">
              Sign in
            </ButtonLink>
          )}
        </div>
      </nav>
    </header>
  );
}
