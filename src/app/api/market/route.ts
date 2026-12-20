import { connection, type NextRequest } from "next/server";
import { act, listFor } from "@/lib/market-server";
import type { MarketAction } from "@/lib/market";

// Prototype identity: a random id each browser keeps in localStorage. A real launch needs accounts.
const viewerOf = (request: NextRequest) => {
  const id = request.headers.get("x-foodsave-user") ?? "";
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
};

const noStore = { "cache-control": "no-store" };

export async function GET(request: NextRequest) {
  await connection();
  const viewer = viewerOf(request);
  if (!viewer) return Response.json({ error: "Missing user id." }, { status: 400, headers: noStore });
  return Response.json({ now: Date.now(), listings: listFor(viewer) }, { headers: noStore });
}

export async function POST(request: NextRequest) {
  const viewer = viewerOf(request);
  if (!viewer) return Response.json({ error: "Missing user id." }, { status: 400, headers: noStore });
  const body = (await request.json().catch(() => null)) as MarketAction | null;
  if (!body) return Response.json({ error: "Invalid request." }, { status: 400, headers: noStore });
  const result = act(viewer, body);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers: noStore });
  return Response.json({ now: Date.now(), listings: listFor(viewer) }, { headers: noStore });
}
