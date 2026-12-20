"use client";

import { AnimatePresence, motion } from "motion/react";
import { Ready, useFood } from "@/lib/store";
import { PageSkeleton } from "@/components/PageSkeleton";

const ago = (now: number, t: number) => {
  const h = Math.max(0, Math.round((now - t) / 3_600_000));
  return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export default function Page() {
  return (
    <Ready fallback={<PageSkeleton />}>
      <Share />
    </Ready>
  );
}

function Share() {
  const { state, scored, now, donate, collect } = useFood();
  const listed = state.donations.filter((d) => d.status === "listed");
  const done = state.donations.filter((d) => d.status === "collected");
  const suggest = scored.filter((i) => i.risk.level === "soon" || i.risk.level === "today").slice(0, 4);

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.05]">Share before it spoils</h1>
      <p className="mt-2 max-w-[62ch] text-lg text-mute">
        Food you won&apos;t finish goes on the neighbourhood board, where a neighbour or association can collect it. Only share sealed or safe food.
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-[28px] bg-glass p-6">
          <h2 className="font-display text-xl font-bold">On the board now</h2>
          {listed.length === 0 && <p className="mt-4 text-mute">Nothing listed. Share something from your kitchen.</p>}
          <ul className="mt-2 divide-y divide-line">
            <AnimatePresence initial={false}>
              {listed.map((d) => (
                <motion.li key={d.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {d.name}, {d.kg} kg
                    </p>
                    <p className="text-sm text-mute">
                      {d.mine ? "Listed by you" : `Listed by ${d.by}`}, {ago(now, d.listedAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => collect(d.id)}
                    className={`rounded-2xl px-4 py-2.5 font-semibold ${d.mine ? "border border-line hover:border-fridge" : "bg-saffron text-fridge"}`}
                  >
                    {d.mine ? "Mark as collected" : "Reserve"}
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>

        <aside className="grid content-start gap-6">
          <section className="rounded-[28px] bg-fridge p-6 text-white">
            <h2 className="font-display text-xl font-bold">You could share</h2>
            <p className="mt-1 text-white/75">Items you may not finish in time.</p>
            {suggest.length === 0 ? (
              <p className="mt-4 text-white/75">Nothing at risk right now.</p>
            ) : (
              <ul className="mt-4 grid gap-2">
                {suggest.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 rounded-2xl bg-shelf px-4 py-3">
                    <span className="min-w-0 font-medium">{i.name}</span>
                    <button onClick={() => donate(i.id)} className="rounded-xl bg-saffron px-3 py-1.5 font-semibold text-fridge">
                      Share
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-[28px] bg-glass p-6">
            <h2 className="font-display text-xl font-bold">Collected</h2>
            {done.length === 0 ? (
              <p className="mt-3 text-mute">Nothing collected yet.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {done.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3">
                    <span className="min-w-0">{d.name}</span>
                    <span className="text-sm text-herb">{d.mine ? `by ${d.by}` : "reserved by you"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
      <p className="mt-6 text-sm text-mute">Board entries from other people are sample data in this prototype.</p>
    </div>
  );
}
