/** Neighbourhood market: types and rules shared by the API route and the Share page. */

export type ListingStatus = "open" | "claimed" | "collected" | "withdrawn" | "expired";

/** A listing as one viewer sees it: the exact address is only sent to the poster and the claimer. */
export interface Listing {
  id: string;
  name: string;
  kg: number;
  mad: number;
  note: string;
  bestBefore: number;
  pickupUntil: number;
  area: string;
  address: string | null;
  status: ListingStatus;
  createdAt: number;
  poster: { name: string; mine: boolean };
  claim: { name: string; at: number; holdUntil: number; mine: boolean } | null;
}

export interface NewListing {
  name: string;
  kg: number;
  mad: number;
  note: string;
  bestBefore: number;
  pickupHours: number;
  area: string;
  address: string;
  posterName: string;
}

export type MarketAction =
  | { action: "post"; listing: NewListing }
  | { action: "claim"; id: string; name: string }
  | { action: "release"; id: string }
  | { action: "collected"; id: string }
  | { action: "withdraw"; id: string }
  | { action: "reset" };

/** A claimer must arrive within this time, otherwise the listing goes back on the market. */
export const CLAIM_HOLD_MS = 2 * 3_600_000;
/** Stops one person from grabbing everything. */
export const MAX_ACTIVE_CLAIMS = 2;
export const MAX_OPEN_POSTS = 10;
export const PICKUP_CHOICES = [
  { hours: 2, label: "Next 2 hours" },
  { hours: 6, label: "Next 6 hours" },
  { hours: 24, label: "Within a day" },
  { hours: 48, label: "Within 2 days" },
];

export interface Me {
  id: string;
  name: string;
  area: string;
  address: string;
}

const ME_KEY = "foodsave:me";

export function loadMe(): Me {
  try {
    const raw = localStorage.getItem(ME_KEY);
    if (raw) {
      const me = JSON.parse(raw) as Me;
      if (me?.id) return me;
    }
  } catch {}
  const me = { id: crypto.randomUUID(), name: "", area: "", address: "" };
  saveMe(me);
  return me;
}

export function saveMe(me: Me) {
  try {
    localStorage.setItem(ME_KEY, JSON.stringify(me));
  } catch {}
}
