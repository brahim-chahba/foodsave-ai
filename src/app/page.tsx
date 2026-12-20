"use client";

import Link from "next/link";
import { useState } from "react";
import { CO2_PER_KG, rankRecipes } from "@/lib/food";
import { Ready, useFood } from "@/lib/store";
import { PageSkeleton } from "@/components/PageSkeleton";
import { AddFood } from "@/components/AddFood";
import { Fridge } from "@/components/Fridge";
import { LEVEL_COLOR } from "@/components/Jar";

export default function Page() {
  return (
    <Ready fallback={<PageSkeleton />}>
      <Today />
    </Ready>
  );
}

function Today() {
  const { scored, now, state, nextDay, reset } = useFood();
  const [adding, setAdding] = useState(false);
  const urgent = scored.filter((i) => i.risk.level === "today" || i.risk.level === "expired");
  const top = rankRecipes(state.items, now, 1)[0];
  const levelOf = new Map(scored.map((i) => [i.tag, i.risk.level] as const));
  const saved = state.current.savedKg;
  const date = new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto max-w-[1280px]">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <p className="text-mute">
            {date}
            {state.offsetDays > 0 && ` (demo: +${state.offsetDays} day${state.offsetDays > 1 ? "s" : ""})`}
          </p>
          <h1 className="mt-1 font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.05]">
            {urgent.length === 0 ? "Nothing to rescue today" : `${urgent.length} thing${urgent.length > 1 ? "s" : ""} to rescue today`}
          </h1>
          {urgent.length > 0 && <p className="mt-2 max-w-[60ch] text-lg text-mute">{urgent.map((i) => i.name).join(", ")}</p>}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button onClick={() => setAdding(true)} className="col-span-2 rounded-2xl bg-saffron px-5 py-3 font-display font-bold text-fridge hover:brightness-105 sm:order-last">
            Add food
          </button>
          <button onClick={nextDay} className="rounded-2xl border border-line bg-glass px-4 py-3 font-medium hover:border-fridge">
            Simulate +1 day
          </button>
          <button onClick={reset} className="rounded-2xl border border-line bg-glass px-4 py-3 font-medium hover:border-fridge">
            Reset demo
          </button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Fridge />

        <aside className="grid content-start gap-6">
          <section className="rounded-[28px] bg-glass p-6">
            <h2 className="font-display text-xl font-bold">Cook this first</h2>
            {top ? (
              <>
                <p className="mt-4 font-display text-2xl font-bold leading-tight">{top.name}</p>
                <p className="text-mute">
                  {top.minutes} min, uses {top.have.length} of {top.ingredients.length} ingredients you have
                </p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {top.ingredients.map((t) => {
                    const lv = levelOf.get(t);
                    return (
                      <li
                        key={t}
                        className={`rounded-full px-3 py-1 text-sm font-medium ${lv ? "text-white" : "border border-line text-mute"}`}
                        style={lv ? { background: LEVEL_COLOR[lv] } : undefined}
                      >
                        {t}
                      </li>
                    );
                  })}
                </ul>
                <Link href="/recipes" className="mt-5 inline-block font-semibold underline decoration-saffron decoration-2 underline-offset-4">
                  See all recipe ideas
                </Link>
              </>
            ) : (
              <p className="mt-3 text-mute">Add food to get recipe ideas.</p>
            )}
          </section>

          <section className="rounded-[28px] bg-glass p-6">
            <h2 className="font-display text-xl font-bold">This week</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <Stat label="food saved" value={`${saved.toFixed(1)} kg`} />
              <Stat label="money saved" value={`${Math.round(state.current.savedMad)} MAD`} />
              <Stat label="CO₂e avoided" value={`${(saved * CO2_PER_KG).toFixed(1)} kg`} />
              <Stat label="wasted" value={`${state.current.wastedKg.toFixed(1)} kg`} warn={state.current.wastedKg > 0} />
            </div>
            <Link href="/impact" className="mt-5 inline-block font-semibold underline decoration-saffron decoration-2 underline-offset-4">
              See your progress
            </Link>
          </section>
        </aside>
      </div>

      <AddFood open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <p className={`font-display text-2xl font-bold tabular ${warn ? "text-harissa" : ""}`}>{value}</p>
      <p className="text-sm text-mute">{label}</p>
    </div>
  );
}
