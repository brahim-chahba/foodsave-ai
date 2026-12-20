"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Ready, useFood } from "@/lib/store";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Sheet } from "@/components/Sheet";
import { loadMe, MAX_ACTIVE_CLAIMS, PICKUP_CHOICES, saveMe, type Listing, type MarketAction, type Me } from "@/lib/market";

const POLL_MS = 4000;

const ago = (now: number, t: number) => {
  const m = Math.max(0, Math.round((now - t) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const left = (now: number, t: number) => {
  const m = Math.max(0, Math.round((t - now) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
};
const clock = (t: number) => new Date(t).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export default function Page() {
  return (
    <Ready fallback={<PageSkeleton />}>
      <Market />
    </Ready>
  );
}

/** Polls the shared market so a claim made on another phone shows up within seconds. */
function useMarket(userId: string) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [serverNow, setServerNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);

  const apply = useCallback((data: { now: number; listings: Listing[] }) => {
    setListings(data.listings);
    setServerNow(data.now);
    setOffline(false);
  }, []);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/market", { headers: { "x-foodsave-user": userId }, cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!stop) apply(data);
      } catch {
        if (!stop) setOffline(true);
      }
    };
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [userId, apply]);

  const send = useCallback(
    async (body: MarketAction): Promise<string | null> => {
      try {
        const res = await fetch("/api/market", {
          method: "POST",
          headers: { "content-type": "application/json", "x-foodsave-user": userId },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          // Refresh so the person sees who won the race.
          const fresh = await fetch("/api/market", { headers: { "x-foodsave-user": userId }, cache: "no-store" }).then((r) => r.json()).catch(() => null);
          if (fresh?.listings) apply(fresh);
          return data?.error ?? "Something went wrong. Try again.";
        }
        apply(data);
        return null;
      } catch {
        setOffline(true);
        return "The market is unreachable. Check your connection.";
      }
    },
    [userId, apply],
  );

  return { listings, serverNow, offline, send };
}

function Market() {
  const { scored, shareId, setShareId, takeOut, creditShared, notify } = useFood();
  const [me, setMe] = useState<Me>(loadMe);
  const { listings, serverNow, offline, send } = useMarket(me.id);
  const [postFor, setPostFor] = useState<string | null>(shareId);
  const [askName, setAskName] = useState<Listing | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Arriving from the fridge's "Post on the market" button opens the form once.
  useEffect(() => {
    if (shareId) setShareId(null);
  }, [shareId, setShareId]);

  const updateMe = (next: Partial<Me>) => {
    const merged = { ...me, ...next };
    setMe(merged);
    saveMe(merged);
  };

  const run = async (id: string, body: MarketAction, success: string) => {
    setBusy(id);
    const error = await send(body);
    setBusy(null);
    notify(error ?? success);
    return !error;
  };

  const claim = async (l: Listing, name = me.name) => {
    if (!name.trim()) return setAskName(l);
    await run(l.id, { action: "claim", id: l.id, name }, `${l.name} is yours. Pick it up within 2 hours.`);
  };

  const all = listings ?? [];
  const board = all.filter((l) => !l.poster.mine && (l.status === "open" || (l.status === "claimed" && !l.claim?.mine)));
  const myPickups = all.filter((l) => l.claim?.mine && l.status === "claimed");
  const myPosts = all.filter((l) => l.poster.mine && (l.status === "open" || l.status === "claimed"));
  const history = all.filter((l) => (l.poster.mine || l.claim?.mine) && (l.status === "collected" || l.status === "expired" || l.status === "withdrawn"));
  const suggest = scored.filter((i) => i.risk.level === "soon" || i.risk.level === "today").slice(0, 4);
  const shareable = scored.filter((i) => i.risk.level !== "expired");
  const openCount = board.filter((l) => l.status === "open").length;

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="font-display text-[clamp(30px,4.4vw,48px)] font-bold leading-[1.05]">Neighbourhood market</h1>
      <p className="mt-2 max-w-[64ch] text-lg text-mute">
        Post food you won&apos;t finish. The first neighbour to claim it gets your address and comes to pick it up. Free, and only sealed or safe food.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-glass px-3 py-1.5">
          {me.name ? (
            <>
              You are <b>{me.name}</b>
              {me.area && <> · {me.area}</>}
            </>
          ) : (
            "Add your name when you first post or claim"
          )}
        </span>
        <span className={`rounded-full px-3 py-1.5 ${offline ? "bg-harissa/10 text-harissa" : "bg-mint"}`}>
          {offline ? "Market offline, retrying…" : listings ? `Live · ${openCount} up for grabs` : "Connecting…"}
        </span>
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-[28px] bg-glass p-6">
          <h2 className="font-display text-xl font-bold">Up for grabs</h2>
          {listings && board.length === 0 && <p className="mt-4 text-mute">Nothing on the market right now. Share something from your fridge.</p>}
          <ul className="mt-2 divide-y divide-line">
            <AnimatePresence initial={false}>
              {board.map((l) => {
                const taken = l.status === "claimed";
                return (
                  <motion.li
                    key={l.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: taken ? 0.55 : 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {l.name}, {l.kg} kg
                      </p>
                      {l.note && <p className="text-[15px]">{l.note}</p>}
                      <p className="text-sm text-mute">
                        {l.poster.name} · {l.area} · {ago(serverNow, l.createdAt)}
                      </p>
                      <p className="text-sm text-mute">
                        Best before {day(l.bestBefore)} · pick up by {clock(l.pickupUntil)}
                      </p>
                    </div>
                    {taken ? (
                      <span className="rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-mute">
                        Claimed by {l.claim?.name} {ago(serverNow, l.claim?.at ?? serverNow)}
                      </span>
                    ) : (
                      <button
                        disabled={busy === l.id}
                        onClick={() => void claim(l)}
                        className="rounded-2xl bg-saffron px-5 py-2.5 font-display font-bold text-fridge hover:brightness-105 disabled:opacity-60"
                      >
                        {busy === l.id ? "Claiming…" : "Claim"}
                      </button>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          <p className="mt-4 text-sm text-mute">
            First come, first served. The exact address appears only to the person who claims. Each person can hold {MAX_ACTIVE_CLAIMS} claims at a time, and a claim lapses after 2 hours if nobody comes.
          </p>
        </section>

        <aside className="grid content-start gap-6">
          {myPickups.length > 0 && (
            <section className="rounded-[28px] bg-saffron p-6 text-fridge">
              <h2 className="font-display text-xl font-bold">Your pickups</h2>
              <ul className="mt-3 grid gap-4">
                {myPickups.map((l) => (
                  <li key={l.id} className="rounded-2xl bg-white/70 p-4">
                    <p className="font-semibold">
                      {l.name}, {l.kg} kg
                    </p>
                    <p className="mt-1 text-sm">From {l.poster.name}</p>
                    <p className="mt-2 font-medium">{l.address}</p>
                    <p className="mt-1 text-sm">
                      Go within <b>{left(serverNow, l.claim?.holdUntil ?? serverNow)}</b>, or it goes back on the market.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={mapsUrl(l.address ?? "")} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-fridge px-3 py-2 text-sm font-semibold text-white">
                        Open in Maps
                      </a>
                      <button disabled={busy === l.id} onClick={() => void run(l.id, { action: "release", id: l.id }, `${l.name} is back on the market for someone else.`)} className="rounded-xl border border-fridge/30 px-3 py-2 text-sm font-semibold">
                        I can&apos;t come
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-[28px] bg-fridge p-6 text-white">
            <h2 className="font-display text-xl font-bold">Your posts</h2>
            {myPosts.length === 0 && <p className="mt-1 text-white/75">Nothing posted. Items at risk are below.</p>}
            <ul className="mt-3 grid gap-3">
              {myPosts.map((l) => (
                <li key={l.id} className="rounded-2xl bg-shelf p-4">
                  <p className="font-semibold">
                    {l.name}, {l.kg} kg
                  </p>
                  {l.status === "claimed" ? (
                    <>
                      <p className="mt-1 text-sm text-[#ffd166]">
                        {l.claim?.name} claimed it {ago(serverNow, l.claim?.at ?? serverNow)} and is on the way. Hold ends in {left(serverNow, l.claim?.holdUntil ?? serverNow)}.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          disabled={busy === l.id}
                          onClick={async () => {
                            if (await run(l.id, { action: "collected", id: l.id }, `${l.name} picked up. ${l.kg} kg saved, thank you!`)) creditShared(l.kg, l.mad);
                          }}
                          className="rounded-xl bg-saffron px-3 py-2 text-sm font-semibold text-fridge"
                        >
                          Picked up
                        </button>
                        <button disabled={busy === l.id} onClick={() => void run(l.id, { action: "release", id: l.id }, `${l.name} is back on the market.`)} className="rounded-xl border border-white/30 px-3 py-2 text-sm font-semibold">
                          They didn&apos;t come
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-white/75">Waiting for a neighbour · until {clock(l.pickupUntil)}</p>
                      <button disabled={busy === l.id} onClick={() => void run(l.id, { action: "withdraw", id: l.id }, `${l.name} removed from the market.`)} className="text-sm font-semibold text-white/80 underline">
                        Remove
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <h3 className="mt-6 font-semibold">You could share</h3>
            {suggest.length === 0 ? (
              <p className="mt-1 text-white/75">Nothing at risk right now.</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {suggest.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 rounded-2xl bg-shelf px-4 py-3">
                    <span className="min-w-0 font-medium">{i.name}</span>
                    <button onClick={() => setPostFor(i.id)} className="rounded-xl bg-saffron px-3 py-1.5 font-semibold text-fridge">
                      Post
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button onClick={() => setPostFor(shareable[0]?.id ?? null)} disabled={!shareable.length} className="mt-3 text-sm font-semibold text-white/80 underline">
              Post another item from your fridge
            </button>
          </section>

          {history.length > 0 && (
            <section className="rounded-[28px] bg-glass p-6">
              <h2 className="font-display text-xl font-bold">History</h2>
              <ul className="mt-3 grid gap-2">
                {history.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3">
                    <span className="min-w-0">{l.name}</span>
                    <span className="text-sm text-mute">
                      {l.status === "collected" ? (l.poster.mine ? `picked up by ${l.claim?.name}` : "you picked it up") : l.status === "expired" ? "nobody came in time" : "removed"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <p className="mt-6 text-sm text-mute">
        Prototype: the market lives on this app&apos;s server, so every phone that opens it sees the same posts. Four sample posts are included.{" "}
        <button className="underline" onClick={() => void run("reset", { action: "reset" }, "Market reset to the sample posts")}>
          Reset the market
        </button>
      </p>

      <PostSheet
        key={postFor ?? "closed"}
        itemId={postFor}
        me={me}
        onClose={() => setPostFor(null)}
        onPost={async (itemId, body, profile) => {
          updateMe(profile);
          const ok = await run("post", body, "Posted. You'll see here when someone claims it.");
          if (ok) {
            takeOut(itemId);
            setPostFor(null);
          }
          return ok;
        }}
      />

      <Sheet open={askName !== null} onClose={() => setAskName(null)} title="Who is picking up?">
        <NameForm
          initial={me.name}
          onDone={(name) => {
            updateMe({ name });
            const l = askName;
            setAskName(null);
            if (l) void claim(l, name);
          }}
        />
      </Sheet>
    </div>
  );
}

function NameForm({ initial, onDone }: { initial: string; onDone: (name: string) => void }) {
  const [name, setName] = useState(initial);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onDone(name.trim());
      }}
      className="grid gap-4"
    >
      <p className="text-mute">The poster sees this name so they know who is at the door.</p>
      <input autoFocus className="w-full rounded-xl border border-line bg-glass px-3 py-2.5 text-base" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your first name" />
      <button type="submit" className="rounded-2xl bg-saffron py-3.5 font-display text-lg font-bold text-fridge">
        Claim it
      </button>
    </form>
  );
}

function PostSheet({
  itemId,
  me,
  onClose,
  onPost,
}: {
  itemId: string | null;
  me: Me;
  onClose: () => void;
  onPost: (itemId: string, body: MarketAction, profile: Partial<Me>) => Promise<boolean>;
}) {
  const { scored } = useFood();
  const [chosen, setChosen] = useState(itemId);
  const [note, setNote] = useState("");
  const [hours, setHours] = useState(6);
  const [name, setName] = useState(me.name);
  const [area, setArea] = useState(me.area);
  const [address, setAddress] = useState(me.address);
  const [safe, setSafe] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const item = scored.find((i) => i.id === chosen);
  const field = "w-full rounded-xl border border-line bg-glass px-3 py-2.5 text-base";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return setError("Choose an item from your fridge.");
    if (item.risk.level === "expired") return setError("This item is past its date. Only share food that is still safe.");
    if (!name.trim() || !area.trim() || !address.trim()) return setError("Add your name, neighbourhood and pickup address.");
    if (!safe) return setError("Confirm the food is safe to share.");
    setSending(true);
    const ok = await onPost(
      item.id,
      {
        action: "post",
        listing: { name: item.name, kg: item.kg, mad: item.mad, note: note.trim() || (item.opened ? "Opened" : "Unopened"), bestBefore: item.expires, pickupHours: hours, area, address, posterName: name },
      },
      { name: name.trim(), area: area.trim(), address: address.trim() },
    );
    setSending(false);
    if (!ok) setError("Could not post. Check the message above and try again.");
  };

  return (
    <Sheet open={itemId !== null} onClose={onClose} title="Post on the market">
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Item from your fridge
          <select className={field} value={chosen ?? ""} onChange={(e) => setChosen(e.target.value)}>
            {scored
              .filter((i) => i.risk.level !== "expired")
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.kg} kg)
                </option>
              ))}
          </select>
        </label>
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Note for neighbours
          <input className={field} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Unopened, bought yesterday" />
        </label>
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Pickup window
          <select className={field} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {PICKUP_CHOICES.map((c) => (
              <option key={c.hours} value={c.hours}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-mute">
          Your name
          <input className={field} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Salma" />
        </label>
        <label className="grid gap-1 text-sm text-mute">
          Neighbourhood (public)
          <input className={field} value={area} maxLength={60} onChange={(e) => setArea(e.target.value)} placeholder="Résidence Al Amal" />
        </label>
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Pickup address (only shown to the person who claims)
          <input className={field} value={address} maxLength={160} onChange={(e) => setAddress(e.target.value)} placeholder="Building B, apt 4, 2nd floor" />
        </label>
        <label className="col-span-2 flex items-start gap-3 rounded-xl bg-mint px-3 py-3 text-[15px]">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={safe} onChange={(e) => setSafe(e.target.checked)} />
          <span>It is sealed or safe to eat, stored properly, and still before its date.</span>
        </label>
        {error && <p className="col-span-2 rounded-xl bg-harissa/10 px-3 py-2 text-harissa">{error}</p>}
        <button type="submit" disabled={sending} className="col-span-2 rounded-2xl bg-saffron py-3.5 font-display text-lg font-bold text-fridge hover:brightness-105 disabled:opacity-60">
          {sending ? "Posting…" : "Post for free"}
        </button>
      </form>
    </Sheet>
  );
}
