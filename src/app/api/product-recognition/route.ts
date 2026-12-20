const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const maxDuration = 120;

export async function POST(request: Request) {
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(contentType)) {
    return Response.json({ error: "Upload a JPEG, PNG, or WebP image." }, { status: 415 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Product matching requires an image smaller than 20 MB." }, { status: 413 });
  }

  const image = await request.arrayBuffer();
  if (image.byteLength === 0) {
    return Response.json({ error: "The uploaded image is empty." }, { status: 400 });
  }
  if (image.byteLength > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Product matching requires an image smaller than 20 MB." }, { status: 413 });
  }

  const backendUrl = (process.env.FOODSAVE_VISION_BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");
  try {
    const response = await fetch(`${backendUrl}/recognize`, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: image,
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    const body = await response.arrayBuffer();
    return new Response(body, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") ?? "application/json",
        "cache-control": "no-store",
      },
    });
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : "The backend request failed.";
    return Response.json(
      { error: `The FoodSave product recognition backend is unavailable: ${message}` },
      { status: 503 },
    );
  }
}
