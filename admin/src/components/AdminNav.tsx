"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard } from "lucide-react";
import Logo from "./Logo";

const items = [
  { href: "/", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/bookings", label: "Bookings", Icon: CalendarDays },
];

export default function AdminNav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col gap-8 border-r border-line p-5 md:flex">
        <Logo />
        <nav aria-label="Admin" className="flex flex-col gap-1">
          {items.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active(href) ? "bg-brand-100 text-brand-600" : "text-ink/70 hover:bg-surface hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <nav aria-label="Admin" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="flex">
          {items.map(({ href, label, Icon }) => (
            <li key={href} className="flex-1">
              <Link href={href} className={`flex flex-col items-center gap-1 py-3 text-xs font-medium ${active(href) ? "text-brand-600" : "text-muted"}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
