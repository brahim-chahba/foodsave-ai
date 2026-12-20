"use client";

import { CO2_PER_KG } from "@/lib/food";
import { Ready, useFood } from "@/lib/store";
import { PageSkeleton } from "@/components/PageSkeleton";

export default function Page() {
  return (
    <Ready fallback={<PageSkeleton />}>
      <Impact />
    </Ready>
  );
}

function Impact() {
  const { state } = useFood();
  const weeks = [...state.weeks, { label: "This week", savedKg: state.current.savedKg, wastedKg: state.current.wastedKg }];
  const saved = weeks.reduce((a, w) => a + w.savedKg, 0);
  const wasted = weeks.reduce((a, w) => a + w.wastedKg, 0);
  const rate = saved + wasted ? Math.round((100 * wasted) / (saved + wasted)) : 0;
  const first = weeks[0];
  const firstRate = first.savedKg + first.wastedKg ? Math.round((100 * first.wastedKg) / (first.savedKg + first.wastedKg)) : 0;
  const latest = state.current.savedKg + state.current.wastedKg > 0 ? weeks[weeks.length - 1] : weeks[weeks.length - 2];
  const latestRate = Math.round((100 * latest.wastedKg) / Math.max(latest.savedKg + latest.wastedKg, 0.001));
  const max = Math.max(...weeks.map((w) => w.savedKg + w.wastedKg), 1);
  // about 11 MAD per kg for past weeks (sample), real prices for this week
  const mad = state.weeks.reduce((a, w) => a + w.savedKg * 11, 0) + state.current.savedMad;

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.05]">
        {latestRate < firstRate ? `Your waste rate fell from ${firstRate}% to ${latestRate}%` : `Your waste rate is ${latestRate}% this week`}
      </h1>
      <p className="mt-2 text-lg text-mute">Four weeks of food that came into your home, and where it went. Overall waste rate: {rate}%.</p>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Big value={`${saved.toFixed(1)} kg`} label="food saved" />
        <Big value={`${Math.round(mad)} MAD`} label="money kept" />
        <Big value={`${(saved * CO2_PER_KG).toFixed(1)} kg`} label="CO₂e avoided" />
        <Big value={`${wasted.toFixed(1)} kg`} label="still wasted" warn />
      </div>

      <section className="mt-6 rounded-[28px] bg-glass p-6">
        <h2 className="font-display text-xl font-bold">Saved and wasted, week by week</h2>
        <div className="mt-6 grid gap-4">
          {weeks.map((w) => (
            <div key={w.label} className="grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-4">
              <span className="text-mute">{w.label}</span>
              <div className="flex h-9 overflow-hidden rounded-xl bg-mint">
                <div className="bg-herb transition-[width] duration-700" style={{ width: `${(100 * w.savedKg) / max}%` }} />
                <div className="bg-harissa transition-[width] duration-700" style={{ width: `${(100 * w.wastedKg) / max}%` }} />
              </div>
              <span className="whitespace-nowrap font-semibold tabular">
                {w.savedKg.toFixed(1)} / {w.wastedKg.toFixed(1)} kg
              </span>
            </div>
          ))}
        </div>
        <p className="mt-5 flex flex-wrap gap-5 text-sm text-mute">
          <span className="flex items-center gap-2">
            <i className="h-3 w-3 rounded bg-herb" /> Saved (eaten or shared)
          </span>
          <span className="flex items-center gap-2">
            <i className="h-3 w-3 rounded bg-harissa" /> Wasted
          </span>
        </p>
      </section>
      <p className="mt-6 text-sm text-mute">
        Earlier weeks are sample data. CO₂e uses about {CO2_PER_KG} kg per kg of food (FAO estimate).
      </p>
    </div>
  );
}

function Big({ value, label, warn }: { value: string; label: string; warn?: boolean }) {
  return (
    <div className="rounded-[28px] bg-glass p-5">
      <p className={`font-display text-[clamp(24px,3vw,34px)] font-bold tabular ${warn ? "text-harissa" : ""}`}>{value}</p>
      <p className="text-mute">{label}</p>
    </div>
  );
}
