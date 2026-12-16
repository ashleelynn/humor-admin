"use client";

import { usePathname } from "next/navigation";
import { AdminNav } from "./admin-nav";

const PUBLIC_PATHS = ["/login", "/denied", "/auth"];

// Shown the instant you click a nav tab, while the next page loads its data. Next.js prefetches this
// shell, so switching pages never looks frozen: the nav highlights the new tab right away.
export default function Loading() {
  const pathname = usePathname();
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) return null;

  return (
    <div className="page" aria-busy="true">
      <AdminNav email="" />
      <main>
        <div className="page-head">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
        </div>
        <div className="skeleton skeleton-panel" />
        <div className="skeleton skeleton-panel short" />
        <span className="sr-only" role="status">
          Loading…
        </span>
      </main>
    </div>
  );
}
