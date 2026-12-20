"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, LEVEL_LABEL, daysLeft, type Storage } from "@/lib/food";
import { useFood, type ScoredItem } from "@/lib/store";
import { Jar, LEVEL_COLOR } from "./Jar";
import { Sheet } from "./Sheet";

const TABS: { key: "all" | Storage; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "fridge", label: "Fridge" },
  { key: "freezer", label: "Freezer" },
  { key: "pantry", label: "Pantry" },
];

export function Fridge() {
  const { scored } = useFood();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const items = scored.filter((i) => tab === "all" || i.storage === tab);
  const selected = scored.find((i) => i.id === openId) ?? null;

  return (
    <section className="rounded-[28px] bg-fridge p-4 text-white sm:p-6" aria-label="Your food, most at risk first">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Your fridge, most at risk first</h2>
        <div className="flex rounded-full bg-shelf p-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${tab === t.key ? "bg-white text-fridge" : "text-white/80 hover:text-white"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-16 text-center text-white/75">Nothing stored here. Add food to start tracking it.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          <AnimatePresence initial={false}>
            {items.map((it) => (
              <motion.li
                key={it.id}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, y: -40, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className="shelf-cell"
              >
                <JarButton item={it} onOpen={() => setOpenId(it.id)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <ItemPanel item={selected} onClose={() => setOpenId(null)} />
    </section>
  );
}

function JarButton({ item, onOpen }: { item: ScoredItem; onOpen: () => void }) {
  const { now } = useFood();
  const d = daysLeft(item, now);
  const urgent = item.risk.level === "today" || item.risk.level === "expired";
  return (
    <button onClick={onOpen} className="group flex w-full flex-col items-center px-2 pt-1 text-center" aria-label={`${item.name}, ${LEVEL_LABEL[item.risk.level]}, risk ${item.risk.score}`}>
      <div className="relative transition-transform group-hover:-translate-y-1">
        <Jar score={item.risk.score} level={item.risk.level} />
        {urgent && (
          <span className="absolute -right-1 top-5 grid h-3.5 w-3.5 place-items-center" aria-hidden="true">
            <span className="absolute inset-0 animate-ping rounded-full bg-harissa/60" />
            <span className="h-3.5 w-3.5 rounded-full border-2 border-fridge bg-harissa" />
          </span>
        )}
      </div>
      <span className="mt-1 line-clamp-1 font-semibold">{item.name}</span>
      <span className="text-sm" style={{ color: urgent ? "#ff9b87" : item.risk.level === "soon" ? "#ffd166" : "#9fe0b8" }}>
        {d < 0 ? "Expired" : d === 0 ? "Expires today" : d === 1 ? "1 day left" : `${d} days left`}
      </span>
    </button>
  );
}

function ItemPanel({ item, onClose }: { item: ScoredItem | null; onClose: () => void }) {
  const { eat, waste, setShareId, now } = useFood();
  const router = useRouter();
  if (!item) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const color = LEVEL_COLOR[item.risk.level];
  const d = daysLeft(item, now);
  const act = (fn: (id: string) => void) => () => {
    onClose();
    fn(item.id);
  };

  return (
    <Sheet open onClose={onClose} title={item.name}>
      <div className="flex items-center gap-5">
        <div className="rounded-3xl bg-fridge p-3">
          <Jar score={item.risk.score} level={item.risk.level} size={84} />
        </div>
        <div>
          <p className="font-display text-5xl font-bold tabular" style={{ color }}>
            {item.risk.score}
          </p>
          <p className="font-semibold" style={{ color }}>
            {LEVEL_LABEL[item.risk.level]}
          </p>
          <p className="text-sm text-mute">waste-risk score out of 100</p>
        </div>
      </div>

      <h3 className="mt-7 font-semibold">Why this score</h3>
      <ul className="mt-2 grid gap-1.5">
        {item.risk.reasons.map((r) => (
          <li key={r} className="rounded-xl bg-mint px-3 py-2">
            {r[0].toUpperCase() + r.slice(1)}
          </li>
        ))}
      </ul>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 text-[15px]">
        <dt className="text-mute">Category</dt>
        <dd>{CATEGORIES[item.cat].label}</dd>
        <dt className="text-mute">Stored in</dt>
        <dd className="capitalize">{item.storage}</dd>
        <dt className="text-mute">Best before</dt>
        <dd>
          {new Date(item.expires).toLocaleDateString("en-GB", { day: "numeric", month: "long" })} ({d < 0 ? "passed" : d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`})
        </dd>
        <dt className="text-mute">Amount</dt>
        <dd className="tabular">
          {item.kg} kg, {item.mad} MAD
        </dd>
      </dl>

      <h3 className="mt-8 font-semibold">What happened to it?</h3>
      <div className="mt-3 grid gap-2.5">
        <button onClick={act(eat)} className="rounded-2xl bg-herb py-3.5 font-display font-bold text-white hover:brightness-110">
          We ate it
        </button>
        <button
          onClick={act((id) => {
            setShareId(id);
            router.push("/share");
          })}
          className="rounded-2xl bg-saffron py-3.5 font-display font-bold text-fridge hover:brightness-105">
          Post on the neighbourhood market
        </button>
        <button onClick={act(waste)} className="rounded-2xl border border-line py-3 font-medium text-mute hover:border-harissa hover:text-harissa">
          It went in the bin
        </button>
      </div>
    </Sheet>
  );
}
