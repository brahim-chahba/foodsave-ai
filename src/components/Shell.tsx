"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useFoodMaybe } from "@/lib/store";

const NAV = [
  { href: "/", label: "Today", icon: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" },
  { href: "/recipes", label: "Recipes", icon: "M5 11h14a7 7 0 0 1-14 0Zm3-3c0-2 2-2 2-4m3 4c0-2 2-2 2-4" },
  { href: "/share", label: "Market", icon: "M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10Z" },
  { href: "/impact", label: "Impact", icon: "M5 20V11m7 9V5m7 15v-6" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const food = useFoodMaybe();
  const toast = food?.toast ?? null;
  const urgent = food ? food.scored.filter((i) => i.risk.level === "today" || i.risk.level === "expired").length : 0;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden md:flex flex-col gap-1 p-5 sticky top-0 h-dvh">
        <Link href="/" className="font-display text-2xl font-bold mb-8 px-3">
          FoodSave
        </Link>
        {NAV.map((n) => {
          const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-colors ${
                on ? "bg-fridge text-white" : "hover:bg-glass"
              }`}
            >
              <NavIcon d={n.icon} />
              {n.label}
              {n.href === "/" && urgent > 0 && (
                <span className="ml-auto rounded-full bg-harissa px-2 text-sm font-semibold text-white tabular">{urgent}</span>
              )}
            </Link>
          );
        })}
        <p className="mt-auto px-3 text-sm text-mute">Prototype with sample data. Your fridge stays in this browser; the market is shared.</p>
      </aside>

      <main className="min-w-0 px-4 pb-28 pt-6 sm:px-8 md:pb-12 md:pt-10">{children}</main>

      <nav className="md:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-glass/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        {NAV.map((n) => {
          const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} className={`relative flex flex-col items-center gap-1 py-2.5 text-[13px] font-medium ${on ? "text-ink" : "text-mute"}`}>
              <NavIcon d={n.icon} />
              {n.label}
              {n.href === "/" && urgent > 0 && (
                <span className="absolute right-[calc(50%-22px)] top-1.5 h-2.5 w-2.5 rounded-full bg-harissa" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8" role="status" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="rounded-2xl bg-fridge px-5 py-3 text-[15px] font-medium text-white shadow-lg"
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function NavIcon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
