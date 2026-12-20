import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  CLAIM_HOLD_MS,
  MAX_ACTIVE_CLAIMS,
  MAX_OPEN_POSTS,
  type Listing,
  type ListingStatus,
  type MarketAction,
  type NewListing,
} from "./market";

/**
 * Prototype market store: one JSON file on the server, shared by every phone and laptop
 * that opens this app. Node runs each request handler to completion between awaits, and
 * claim() never awaits, so two people tapping "Claim" at once cannot both win.
 */

interface Stored {
  id: string;
  name: string;
  kg: number;
  mad: number;
  note: string;
  bestBefore: number;
  pickupUntil: number;
  area: string;
  address: string;
  posterId: string;
  posterName: string;
  claimerId: string | null;
  claimerName: string | null;
  claimedAt: number | null;
  status: ListingStatus;
  createdAt: number;
}

interface Db {
  listings: Stored[];
}

const FILE = path.join(process.cwd(), ".data", "market.json");
const HOUR = 3_600_000;
const memory = globalThis as typeof globalThis & { __foodsaveMarket?: Db };

function seed(now = Date.now()): Db {
  const mk = (name: string, kg: number, mad: number, note: string, poster: string, area: string, address: string, agoH: number, pickupH: number, bestH: number): Stored => ({
    id: crypto.randomUUID(),
    name, kg, mad, note,
    bestBefore: now + bestH * HOUR,
    pickupUntil: now + pickupH * HOUR,
    area, address,
    posterId: `sample-${poster}`,
    posterName: poster,
    claimerId: null, claimerName: null, claimedAt: null,
    status: "open",
    createdAt: now - agoH * HOUR,
  });
  return {
    listings: [
      mk("Msemen, 6 pieces", 0.5, 12, "Made this morning", "Bakery corner", "Rue Tarik", "Bakery corner, 14 Rue Tarik, ask at the counter", 1, 5, 20),
      mk("Oranges", 1.5, 9, "Bag of about 8", "Amina", "Résidence Al Amal", "Résidence Al Amal, building A, apt 9, 3rd floor", 3, 20, 96),
      mk("Couscous (sealed)", 1, 16, "Unopened 1 kg pack", "Karim", "Student residence", "Student residence, block C, room 12", 20, 30, 2400),
      mk("Peppers and courgettes", 2, 14, "From the souk, a bit too much", "Family Benali", "Quartier Mhannech", "7 Derb Mhannech, green door, ring twice", 6, 10, 48),
    ],
  };
}

function db(): Db {
  if (!memory.__foodsaveMarket) {
    let loaded: Db | null = null;
    try {
      const parsed = JSON.parse(readFileSync(FILE, "utf8")) as Db;
      if (Array.isArray(parsed?.listings)) loaded = parsed;
    } catch {}
    memory.__foodsaveMarket = loaded ?? seed();
  }
  return memory.__foodsaveMarket;
}

function persist() {
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(`${FILE}.tmp`, JSON.stringify(db(), null, 1));
    renameSync(`${FILE}.tmp`, FILE);
  } catch (error) {
    console.error("FoodSave market: could not save", error);
  }
}

/** Lapsed claims go back on the market; listings past their pickup time close. */
function sweep(now: number) {
  let changed = false;
  for (const l of db().listings) {
    if (l.status === "claimed" && l.claimedAt !== null && now > holdUntil(l)) {
      Object.assign(l, { status: "open", claimerId: null, claimerName: null, claimedAt: null });
      changed = true;
    }
    if (l.status === "open" && now > l.pickupUntil) {
      l.status = "expired";
      changed = true;
    }
  }
  if (changed) persist();
}

const holdUntil = (l: Stored) => Math.min((l.claimedAt ?? 0) + CLAIM_HOLD_MS, l.pickupUntil);

function view(l: Stored, viewer: string): Listing {
  const mine = l.posterId === viewer;
  const claimedByMe = l.claimerId !== null && l.claimerId === viewer;
  return {
    id: l.id,
    name: l.name,
    kg: l.kg,
    mad: l.mad,
    note: l.note,
    bestBefore: l.bestBefore,
    pickupUntil: l.pickupUntil,
    area: l.area,
    address: mine || claimedByMe ? l.address : null,
    status: l.status,
    createdAt: l.createdAt,
    poster: { name: l.posterName, mine },
    claim: l.claimedAt !== null ? { name: l.claimerName ?? "", at: l.claimedAt, holdUntil: holdUntil(l), mine: claimedByMe } : null,
  };
}

/** What one viewer may see: everything live, plus finished listings they took part in. */
export function listFor(viewer: string, now = Date.now()): Listing[] {
  sweep(now);
  return db()
    .listings.filter((l) => l.status === "open" || l.status === "claimed" || l.posterId === viewer || l.claimerId === viewer)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((l) => view(l, viewer));
}

export type Result = { ok: true } | { ok: false; status: number; error: string };

const fail = (status: number, error: string): Result => ({ ok: false, status, error });
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);

function post(viewer: string, input: NewListing, now: number): Result {
  const name = text(input?.name, 60);
  const posterName = text(input?.posterName, 40);
  const area = text(input?.area, 60);
  const address = text(input?.address, 160);
  const kg = num(input?.kg, 0.01, 50);
  const mad = num(input?.mad, 0, 5000);
  const pickupHours = num(input?.pickupHours, 1, 72);
  const bestBefore = num(input?.bestBefore, 0, now + 3650 * 24 * HOUR);
  if (!name || !posterName || !area || !address) return fail(400, "Name, your name, neighbourhood and pickup address are all needed.");
  if (kg === null || mad === null || pickupHours === null || bestBefore === null) return fail(400, "Some details are out of range.");
  if (bestBefore < now) return fail(400, "This food is past its date and can't be shared.");
  const open = db().listings.filter((l) => l.posterId === viewer && (l.status === "open" || l.status === "claimed")).length;
  if (open >= MAX_OPEN_POSTS) return fail(429, `You already have ${MAX_OPEN_POSTS} items on the market.`);

  db().listings.push({
    id: crypto.randomUUID(),
    name, kg, mad,
    note: text(input?.note, 120),
    bestBefore,
    pickupUntil: Math.min(now + pickupHours * HOUR, bestBefore + 24 * HOUR),
    area, address,
    posterId: viewer,
    posterName,
    claimerId: null, claimerName: null, claimedAt: null,
    status: "open",
    createdAt: now,
  });
  return { ok: true };
}

function claim(viewer: string, id: string, name: string, now: number): Result {
  const l = db().listings.find((x) => x.id === id);
  if (!l) return fail(404, "This listing no longer exists.");
  if (l.posterId === viewer) return fail(400, "You can't claim your own food.");
  if (l.status !== "open") return fail(409, l.status === "claimed" ? `Too late: ${l.claimerName} claimed it first.` : "This listing is closed.");
  const active = db().listings.filter((x) => x.claimerId === viewer && x.status === "claimed").length;
  if (active >= MAX_ACTIVE_CLAIMS) return fail(429, `Pick up your ${MAX_ACTIVE_CLAIMS} current claims first, so others get a chance.`);
  const claimer = text(name, 40);
  if (!claimer) return fail(400, "Add your name so the poster knows who is coming.");
  Object.assign(l, { status: "claimed", claimerId: viewer, claimerName: claimer, claimedAt: now });
  return { ok: true };
}

export function act(viewer: string, body: MarketAction, now = Date.now()): Result {
  sweep(now);
  if (body?.action === "post") return save(post(viewer, body.listing, now));
  if (body?.action === "reset") {
    memory.__foodsaveMarket = seed(now);
    return save({ ok: true });
  }
  if (body?.action === "claim") return save(claim(viewer, text(body.id, 64), body.name, now));

  const l = db().listings.find((x) => x.id === text((body as { id?: unknown })?.id, 64));
  if (!l) return fail(404, "This listing no longer exists.");
  const poster = l.posterId === viewer;
  const claimer = l.claimerId === viewer;
  switch (body?.action) {
    case "release": // the claimer can't come, or the poster reports a no-show
      if (l.status !== "claimed" || !(poster || claimer)) return fail(400, "Nothing to release.");
      Object.assign(l, { status: "open", claimerId: null, claimerName: null, claimedAt: null });
      return save({ ok: true });
    case "collected":
      if (!poster || l.status !== "claimed") return fail(400, "Only the poster can confirm a pickup.");
      l.status = "collected";
      return save({ ok: true });
    case "withdraw":
      if (!poster || (l.status !== "open" && l.status !== "claimed")) return fail(400, "Only open listings you posted can be removed.");
      l.status = "withdrawn";
      return save({ ok: true });
    default:
      return fail(400, "Unknown action.");
  }
}

function save(result: Result): Result {
  if (result.ok) persist();
  return result;
}
