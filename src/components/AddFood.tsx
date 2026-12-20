"use client";

import { useRef, useState } from "react";
import { CATEGORIES, DAY, PRESETS, type Category, type Storage } from "@/lib/food";
import { useFood } from "@/lib/store";
import { Sheet } from "./Sheet";
import { VisionScanner, type DetectedFood } from "./VisionScanner";

const toDateInput = (t: number) => new Date(t).toISOString().slice(0, 10);

export function AddFood({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addItem, now } = useFood();
  const formRef = useRef<HTMLFormElement>(null);
  const blank = { name: "", tag: "", cat: "dairy" as Category, storage: "fridge" as Storage, kg: 0.5, mad: 10, date: toDateInput(now + 7 * DAY), opened: false };
  const [f, setF] = useState(blank);
  const [error, setError] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [detectedName, setDetectedName] = useState("");
  const [modelSelection, setModelSelection] = useState(false);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const useDetection = (food: DetectedFood) => {
    setF({
      name: food.name,
      tag: food.tag,
      cat: food.cat,
      storage: food.storage,
      kg: food.kg,
      mad: food.mad,
      date: food.source === "model" ? "" : toDateInput(now + CATEGORIES[food.cat].life * DAY),
      opened: false,
    });
    setDetectedName(
      food.source === "detector"
        ? `${food.name} · ${Math.round(food.confidence * 100)}% confidence`
        : `${food.name} · image ${food.imageSimilarity.toFixed(3)}, caption ${food.captionSimilarity.toFixed(3)}`,
    );
    setModelSelection(food.source === "model");
    setError("");
    if (food.source === "model") {
      window.requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setError("Give the food a name, for example “Yogurt”.");
    if (!f.date) return setError(modelSelection ? "Enter the expiry date printed on the package before saving." : "Pick an expiry date.");
    const expires = new Date(`${f.date}T12:00:00`).getTime();
    if (Number.isNaN(expires)) return setError("Pick an expiry date.");
    const name = f.name.trim();
    addItem({
      name,
      tag: f.tag || name.toLowerCase().replace(/s$/, "").split(" ")[0],
      cat: f.cat,
      storage: f.storage,
      kg: Number(f.kg) || 0.5,
      mad: Number(f.mad) || 0,
      expires,
      opened: f.opened,
    });
    setF(blank);
    setDetectedName("");
    setModelSelection(false);
    setError("");
    if (!scanOpen) onClose();
  };

  const field = "w-full rounded-xl border border-line bg-glass px-3 py-2.5 text-base";

  return (
    <Sheet open={open} onClose={onClose} title="Add food">
      <p className="mb-3 text-mute">Tap a common item to fill everything in, then adjust if needed.</p>
      <button
        type="button"
        className="mb-3 w-full rounded-xl border border-fridge px-4 py-3 text-left font-semibold hover:bg-mint"
        aria-expanded={scanOpen}
        onClick={() => setScanOpen((current) => !current)}
      >
        {scanOpen ? "Hide food scanner" : "Scan a photo or video"}
      </button>
      {scanOpen && <VisionScanner onSelect={useDetection} />}
      <div className="mb-6 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => {
              setF({ name: p.name, tag: p.tag, cat: p.cat, storage: p.storage, kg: p.kg, mad: p.mad, date: toDateInput(now + p.days * DAY), opened: false });
              setDetectedName("");
              setModelSelection(false);
            }}
            className={`rounded-full border px-4 py-2 font-medium transition-colors ${
              f.name === p.name ? "border-fridge bg-fridge text-white" : "border-line hover:border-fridge"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      <form ref={formRef} onSubmit={submit} className="grid grid-cols-2 gap-4">
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Name
          <input
            id="add-name"
            className={field}
            value={f.name}
            onChange={(e) => {
              setF((s) => ({ ...s, name: e.target.value, tag: "" }));
              setDetectedName("");
              setModelSelection(false);
            }}
            placeholder="Yogurt"
          />
        </label>
        {detectedName && (
          <p className="col-span-2 -mt-2 text-sm text-mute">
            {modelSelection ? "Top model suggestion:" : "Detected:"} {detectedName}. Scores are not probabilities; check the details before saving.
          </p>
        )}
        {modelSelection && (
          <p className="col-span-2 -mt-2 text-sm text-mute">
            The model cannot determine the expiry date. Read it from the package and enter it below.
          </p>
        )}
        <label className="grid gap-1 text-sm text-mute">
          Category
          <select
            id="add-cat"
            className={field}
            value={f.cat}
            onChange={(e) => {
              const cat = e.target.value as Category;
              setF((s) => ({ ...s, cat, date: modelSelection ? s.date : toDateInput(now + CATEGORIES[cat].life * DAY) }));
            }}
          >
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-mute">
          Stored in
          <select id="add-storage" className={field} value={f.storage} onChange={(e) => set("storage", e.target.value as Storage)}>
            <option value="fridge">Fridge</option>
            <option value="freezer">Freezer</option>
            <option value="pantry">Pantry</option>
          </select>
        </label>
        <label className="col-span-2 grid gap-1 text-sm text-mute">
          Best before
          <input id="add-date" type="date" className={field} value={f.date} onChange={(e) => set("date", e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm text-mute">
          Weight (kg)
          <input id="add-kg" type="number" step="0.01" min="0.05" className={field} value={f.kg} onChange={(e) => set("kg", Number(e.target.value))} />
        </label>
        <label className="grid gap-1 text-sm text-mute">
          Price (MAD)
          <input id="add-mad" type="number" step="0.5" min="0" className={field} value={f.mad} onChange={(e) => set("mad", Number(e.target.value))} />
        </label>
        <label className="col-span-2 flex items-center gap-3 text-base">
          <input id="add-opened" type="checkbox" className="h-5 w-5 accent-fridge" checked={f.opened} onChange={(e) => set("opened", e.target.checked)} />
          Already opened
        </label>
        {error && <p className="col-span-2 rounded-xl bg-harissa/10 px-3 py-2 text-harissa">{error}</p>}
        <button type="submit" className="col-span-2 mt-2 rounded-2xl bg-saffron py-3.5 font-display text-lg font-bold text-fridge hover:brightness-105">
          {detectedName ? "Save food to fridge" : "Add to fridge"}
        </button>
      </form>
    </Sheet>
  );
}
