"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { DAY, risk, seedState, uid, type FoodState, type Item, type Risk } from "./food";

const KEY = "foodsave:v1";

export interface Toast {
  id: number;
  text: string;
}

export type ScoredItem = Item & { risk: Risk };

interface Store {
  state: FoodState;
  now: number;
  scored: ScoredItem[];
  toast: Toast | null;
  addItem: (item: Omit<Item, "id" | "addedAt">) => void;
  eat: (id: string) => void;
  cook: (ids: string[], recipe: string) => void;
  waste: (id: string) => void;
  donate: (id: string) => void;
  collect: (id: string) => void;
  nextDay: () => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

/**
 * Loads state on the client only, so nothing time-based runs during prerender.
 * Always renders {children} (required by Next 16 instant-navigation validation);
 * pages wrap their content in <Ready> to show a skeleton until data is loaded.
 */
export function FoodProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FoodState | null>(null);

  useEffect(() => {
    let loaded: FoodState | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FoodState;
        if (parsed?.items) loaded = parsed;
      }
    } catch {}
    setState(loaded ?? seedState());
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  }, [state]);

  if (!state) return <Ctx.Provider value={null}>{children}</Ctx.Provider>;
  return (
    <Loaded state={state} setState={setState as Dispatch<SetStateAction<FoodState>>}>
      {children}
    </Loaded>
  );
}

function Loaded({ state, setState, children }: { state: FoodState; setState: Dispatch<SetStateAction<FoodState>>; children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);

  const say = useCallback((text: string) => {
    const t = { id: Date.now(), text };
    setToast(t);
    setTimeout(() => setToast((cur) => (cur?.id === t.id ? null : cur)), 2600);
  }, []);

  const [clock] = useState(() => Date.now());
  const now = clock + state.offsetDays * DAY;

  const scored = useMemo(
    () => state.items.map((it) => ({ ...it, risk: risk(it, now) })).sort((a, b) => b.risk.score - a.risk.score),
    [state.items, now],
  );

  const take = (id: string) => state.items.find((i) => i.id === id);

  const store: Store = {
    state,
    now,
    scored,
    toast,
    addItem: (item) => {
      setState((s) => ({ ...s, items: [...s.items, { ...item, id: uid(), addedAt: now }] }));
      say(`${item.name} added to your fridge`);
    },
    eat: (id) => {
      const it = take(id);
      if (!it) return;
      setState((s) => ({
        ...s,
        items: s.items.filter((i) => i.id !== id),
        current: { ...s.current, savedKg: s.current.savedKg + it.kg, savedMad: s.current.savedMad + it.mad },
      }));
      say(`${it.name} eaten: ${it.kg} kg and ${it.mad} MAD saved`);
    },
    cook: (ids, recipe) => {
      const used = state.items.filter((i) => ids.includes(i.id));
      if (!used.length) return;
      const kg = used.reduce((a, i) => a + i.kg, 0);
      const mad = used.reduce((a, i) => a + i.mad, 0);
      setState((s) => ({
        ...s,
        items: s.items.filter((i) => !ids.includes(i.id)),
        current: { ...s.current, savedKg: s.current.savedKg + kg, savedMad: s.current.savedMad + mad },
      }));
      say(`${recipe} cooked: ${used.length} item${used.length > 1 ? "s" : ""} rescued, ${kg.toFixed(1)} kg saved`);
    },
    waste: (id) => {
      const it = take(id);
      if (!it) return;
      setState((s) => ({
        ...s,
        items: s.items.filter((i) => i.id !== id),
        current: { ...s.current, wastedKg: s.current.wastedKg + it.kg },
      }));
      say(`${it.name} logged as wasted. We'll warn you earlier next time.`);
    },
    donate: (id) => {
      const it = take(id);
      if (!it) return;
      setState((s) => ({
        ...s,
        items: s.items.filter((i) => i.id !== id),
        donations: [
          { id: uid(), name: it.name, kg: it.kg, mad: it.mad, status: "listed", by: "You", mine: true, listedAt: now },
          ...s.donations,
        ],
      }));
      say(`${it.name} listed on the neighbourhood board`);
    },
    collect: (id) => {
      const d = state.donations.find((x) => x.id === id);
      if (!d) return;
      setState((s) => ({
        ...s,
        donations: s.donations.map((x) =>
          x.id === id ? { ...x, status: "collected", by: x.mine ? "Neighbourhood association" : "You" } : x,
        ),
        current: d.mine
          ? { ...s.current, savedKg: s.current.savedKg + d.kg, savedMad: s.current.savedMad + d.mad }
          : s.current,
      }));
      say(d.mine ? `${d.name} collected. Thank you for sharing.` : `You reserved ${d.name}`);
    },
    nextDay: () => {
      setState((s) => ({ ...s, offsetDays: s.offsetDays + 1 }));
      say("One day later: risk scores updated");
    },
    reset: () => {
      setState(seedState(clock));
      say("Demo data restored");
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** For components inside <Ready>: the store is guaranteed to be loaded. */
export function useFood() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useFood must be used inside <Ready>");
  return ctx;
}

/** For always-rendered chrome (nav, toasts): null until the store has loaded. */
export function useFoodMaybe() {
  return useContext(Ctx);
}

/** Renders children once the store is loaded, otherwise a fallback. */
export function Ready({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return useContext(Ctx) ? <>{children}</> : <>{fallback}</>;
}
