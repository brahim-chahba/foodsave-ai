"use client";

import { rankRecipes } from "@/lib/food";
import { Ready, useFood } from "@/lib/store";
import { PageSkeleton } from "@/components/PageSkeleton";
import { LEVEL_COLOR } from "@/components/Jar";

export default function Page() {
  return (
    <Ready fallback={<PageSkeleton />}>
      <Recipes />
    </Ready>
  );
}

function Recipes() {
  const { state, now, scored, cook } = useFood();
  const recipes = rankRecipes(state.items, now, 9);
  // most at-risk item for each ingredient tag
  const byTag = new Map<string, (typeof scored)[number]>();
  for (const it of scored) if (!byTag.has(it.tag)) byTag.set(it.tag, it);

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.05]">Cook what's at risk</h1>
      <p className="mt-2 max-w-[62ch] text-lg text-mute">
        Recipes are ranked by how urgent their ingredients are in your kitchen. The first one rescues the most food.
      </p>

      {recipes.length === 0 ? (
        <p className="mt-10 rounded-3xl bg-glass p-8 text-mute">Your fridge is empty. Add food on the Today page to get ideas.</p>
      ) : (
        <ol className="mt-8 grid gap-4">
          {recipes.map((r, i) => {
            const ids = r.have.map((t) => byTag.get(t)?.id).filter(Boolean) as string[];
            const best = i === 0;
            return (
              <li key={r.name} className={`grid gap-5 rounded-[28px] p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${best ? "bg-fridge text-white" : "bg-glass"}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <h2 className={`font-display font-bold ${best ? "text-3xl" : "text-2xl"}`}>{r.name}</h2>
                    <span className={best ? "text-white/75" : "text-mute"}>
                      {r.minutes} min, rescues {r.have.length} item{r.have.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {r.ingredients.map((t) => {
                      const it = byTag.get(t);
                      return (
                        <li
                          key={t}
                          className={`rounded-full px-3 py-1 text-sm font-medium ${it ? "text-white" : best ? "border border-white/30 text-white/70" : "border border-line text-mute"}`}
                          style={it ? { background: LEVEL_COLOR[it.risk.level] } : undefined}
                        >
                          {t}
                          {it && <span className="sr-only">, in your kitchen</span>}
                        </li>
                      );
                    })}
                  </ul>
                  <p className={`mt-3 max-w-[70ch] ${best ? "text-white/85" : "text-mute"}`}>{r.steps}</p>
                </div>
                <button
                  onClick={() => cook(ids, r.name)}
                  className={`rounded-2xl px-6 py-3.5 font-display font-bold ${best ? "bg-saffron text-fridge" : "border border-line hover:border-fridge"}`}
                >
                  We cooked it
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-6 text-sm text-mute">Coloured ingredients are already in your kitchen: red to use today, yellow soon, green fresh.</p>
    </div>
  );
}
