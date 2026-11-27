import Link from "next/link";
import { Fragment } from "react";
import { IconHome } from "./Icons";

export type Crumb = { label: string; href?: string };

/** Breadcrumb trail. "home" is always first; the last item is the current page. */
export default function Crumbs({ items }: { items: Crumb[] }) {
  const all: Crumb[] = [{ label: "home", href: "/" }, ...items];
  const parent = [...all].reverse().find((c, i) => i > 0 && c.href && c.href !== "#")?.href ?? "/";
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link href={parent} className="crumb crumb-back" aria-label="Back">‹</Link>
      {all.map((c, i) => {
        const last = i === all.length - 1;
        // middle crumbs collapse on phones
        const mid = i > 0 && !last ? " crumb-mid" : "";
        return (
          <Fragment key={`${c.label}-${i}`}>
            {i > 0 && <span className={`sep${mid}`} aria-hidden>›</span>}
            {last ? (
              <span className={`crumb on${mid}`} aria-current="page">{c.label}</span>
            ) : (
              <Link href={c.href ?? "#"} className={`crumb${mid}`}>
                {i === 0 && <IconHome />} {c.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
