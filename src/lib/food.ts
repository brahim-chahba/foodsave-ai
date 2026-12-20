export type Category = "dairy" | "meat" | "veg" | "fruit" | "bread" | "eggs" | "leftovers" | "pantry";
export type Storage = "fridge" | "freezer" | "pantry";
export type Level = "expired" | "today" | "soon" | "fresh";

export interface Item {
  id: string;
  name: string;
  tag: string;
  cat: Category;
  storage: Storage;
  kg: number;
  mad: number;
  expires: number; // epoch ms
  opened: boolean;
  addedAt: number;
}

export interface Donation {
  id: string;
  name: string;
  kg: number;
  mad: number;
  status: "listed" | "collected";
  by: string;
  mine: boolean;
  listedAt: number;
}

export interface WeekLog {
  label: string;
  savedKg: number;
  wastedKg: number;
}

export const DAY = 86_400_000;
export const CO2_PER_KG = 2.5; // FAO estimate, kg CO2e per kg of food wasted

export const CATEGORIES: Record<Category, { label: string; life: number }> = {
  dairy: { label: "Dairy", life: 7 },
  meat: { label: "Meat & fish", life: 3 },
  veg: { label: "Vegetables", life: 7 },
  fruit: { label: "Fruit", life: 7 },
  bread: { label: "Bread", life: 3 },
  eggs: { label: "Eggs", life: 21 },
  leftovers: { label: "Leftovers", life: 3 },
  pantry: { label: "Pantry", life: 120 },
};

const FAST_SPOILING: Category[] = ["meat", "leftovers"];

const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const daysLeft = (item: Item, now: number) =>
  Math.round((startOfDay(item.expires) - startOfDay(now)) / DAY);

export interface Risk {
  score: number;
  level: Level;
  reasons: string[];
}

/**
 * Explainable waste-risk score (v1, rule-based).
 * relative = 100 × (1 − days_left / typical_life)   how far through its life it is
 * absolute = 100 × (1 − days_left / 7)              how soon, on a one-week horizon
 * score = (relative + absolute) / 2
 *   × 0.3 if frozen, + 15 if opened, + 10 if fast-spoiling,
 *   floor 80 when ≤ 1 day left (not frozen), 100 when expired.
 */
export function risk(item: Item, now: number): Risk {
  const d = daysLeft(item, now);
  const { life, label } = CATEGORIES[item.cat];
  if (d < 0) {
    return { score: 100, level: "expired", reasons: [`Expired ${-d} day${d === -1 ? "" : "s"} ago`] };
  }
  const frozen = item.storage === "freezer";
  const reasons = [
    `${d === 0 ? "Expires today" : `${d} day${d === 1 ? "" : "s"} left`} of about ${life} for ${label.toLowerCase()}`,
  ];
  const relative = Math.max(0, 100 * (1 - d / life));
  const absolute = Math.max(0, 100 * (1 - d / 7));
  let score = (relative + absolute) / 2;
  if (frozen) {
    score *= 0.3;
    reasons.push("frozen, so it keeps longer");
  }
  if (item.opened && !frozen) {
    score += 15;
    reasons.push("opened");
  }
  if (FAST_SPOILING.includes(item.cat) && !frozen) {
    score += 10;
    reasons.push("spoils fast");
  }
  if (d <= 1 && !frozen) score = Math.max(score, 80);
  score = Math.round(Math.min(score, 99));
  const level: Level = score >= 75 ? "today" : score >= 45 ? "soon" : "fresh";
  return { score, level, reasons };
}

export const LEVEL_LABEL: Record<Level, string> = {
  expired: "Expired",
  today: "Use today",
  soon: "Use soon",
  fresh: "Fresh",
};

export interface Recipe {
  name: string;
  minutes: number;
  ingredients: string[];
  steps: string;
}

export const RECIPES: Recipe[] = [
  { name: "Shakshuka", minutes: 20, ingredients: ["tomato", "egg", "onion", "pepper"], steps: "Soften onion and pepper, add chopped tomatoes, then crack the eggs in and cover until set." },
  { name: "Pain perdu", minutes: 15, ingredients: ["bread", "milk", "egg"], steps: "Whisk milk and eggs, soak day-old bread, then fry in butter until golden." },
  { name: "Chicken and vegetable tagine", minutes: 50, ingredients: ["chicken", "zucchini", "carrot", "onion"], steps: "Brown the chicken with onion and spices, layer the vegetables on top and simmer, covered." },
  { name: "Banana smoothie", minutes: 5, ingredients: ["banana", "milk", "yogurt"], steps: "Blend everything with ice. Overripe bananas make it sweeter." },
  { name: "Harira-style lentil soup", minutes: 40, ingredients: ["lentils", "tomato", "carrot", "onion"], steps: "Simmer lentils with tomato, carrot and onion, then finish with coriander and lemon." },
  { name: "Leftover tagine wraps", minutes: 10, ingredients: ["tagine", "bread", "cheese"], steps: "Warm the leftovers, fill the bread, add cheese and toast until it melts." },
  { name: "Vegetable omelette", minutes: 15, ingredients: ["egg", "zucchini", "cheese"], steps: "Grate the zucchini, cook it briefly, then add beaten eggs and cheese." },
  { name: "Yogurt and fruit bowl", minutes: 5, ingredients: ["yogurt", "banana"], steps: "Slice the fruit over the yogurt and add honey or nuts." },
  { name: "Seven-vegetable couscous", minutes: 60, ingredients: ["carrot", "zucchini", "chicken", "couscous"], steps: "Simmer the vegetables and chicken in broth, then steam the couscous over the top." },
];

export interface RankedRecipe extends Recipe {
  have: string[];
  score: number;
}

/** Recipe score = Σ risk of the matching items × √(share of ingredients available). */
export function rankRecipes(items: Item[], now: number, limit = 4): RankedRecipe[] {
  const best = new Map<string, number>();
  for (const it of items) {
    const s = risk(it, now).score;
    best.set(it.tag, Math.max(best.get(it.tag) ?? 0, s));
  }
  return RECIPES.map((r) => {
    const have = r.ingredients.filter((t) => best.has(t));
    const sum = have.reduce((a, t) => a + (best.get(t) ?? 0), 0);
    return { ...r, have, score: sum * Math.sqrt(have.length / r.ingredients.length) };
  })
    .filter((r) => r.have.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export interface Preset {
  name: string;
  tag: string;
  cat: Category;
  kg: number;
  mad: number;
  days: number;
  storage: Storage;
}

export const PRESETS: Preset[] = [
  { name: "Milk", tag: "milk", cat: "dairy", kg: 1, mad: 7, days: 4, storage: "fridge" },
  { name: "Yogurt", tag: "yogurt", cat: "dairy", kg: 0.5, mad: 12, days: 10, storage: "fridge" },
  { name: "Tomatoes", tag: "tomato", cat: "veg", kg: 1, mad: 7, days: 5, storage: "fridge" },
  { name: "Khobz", tag: "bread", cat: "bread", kg: 0.4, mad: 3, days: 2, storage: "pantry" },
  { name: "Chicken", tag: "chicken", cat: "meat", kg: 1, mad: 70, days: 2, storage: "fridge" },
  { name: "Bananas", tag: "banana", cat: "fruit", kg: 1, mad: 14, days: 5, storage: "pantry" },
  { name: "Eggs", tag: "egg", cat: "eggs", kg: 0.36, mad: 9, days: 20, storage: "fridge" },
  { name: "Carrots", tag: "carrot", cat: "veg", kg: 1, mad: 5, days: 10, storage: "fridge" },
];

export const uid = () => Math.random().toString(36).slice(2, 10);

export function seedState(now = Date.now()) {
  const mk = (name: string, tag: string, cat: Category, storage: Storage, kg: number, mad: number, d: number, opened = false): Item => ({
    id: uid(), name, tag, cat, storage, kg, mad, expires: now + d * DAY, opened, addedAt: now - DAY,
  });
  return {
    offsetDays: 0,
    items: [
      mk("Milk", "milk", "dairy", "fridge", 1, 7, 1, true),
      mk("Leftover tagine", "tagine", "leftovers", "fridge", 0.6, 20, 1, true),
      mk("Khobz", "bread", "bread", "pantry", 0.4, 3, 1),
      mk("Chicken breast", "chicken", "meat", "fridge", 0.5, 35, 2),
      mk("Tomatoes", "tomato", "veg", "fridge", 1, 7, 2),
      mk("Bananas", "banana", "fruit", "pantry", 1, 14, 3),
      mk("Yogurt", "yogurt", "dairy", "fridge", 0.5, 12, 3),
      mk("Zucchini", "zucchini", "veg", "fridge", 0.5, 4, 5),
      mk("Eggs", "egg", "eggs", "fridge", 0.36, 9, 6),
      mk("Carrots", "carrot", "veg", "fridge", 1, 5, 9),
      mk("Cheese", "cheese", "dairy", "fridge", 0.2, 15, 12),
      mk("Lentils", "lentils", "pantry", "pantry", 1, 18, 150),
      mk("Frozen chicken", "chicken", "meat", "freezer", 1, 65, 60),
    ] as Item[],
    donations: [
      { id: uid(), name: "Oranges", kg: 1.5, mad: 9, status: "listed", by: "Neighbour, building B", mine: false, listedAt: now - 3 * 3_600_000 },
      { id: uid(), name: "Couscous (sealed)", kg: 1, mad: 16, status: "listed", by: "Student residence, room 12", mine: false, listedAt: now - 20 * 3_600_000 },
      { id: uid(), name: "Msemen, 6 pieces", kg: 0.5, mad: 12, status: "listed", by: "Bakery corner, Rue Tarik", mine: false, listedAt: now - 1 * 3_600_000 },
      { id: uid(), name: "Peppers and courgettes", kg: 2, mad: 14, status: "listed", by: "Family, building D", mine: false, listedAt: now - 6 * 3_600_000 },
    ] as Donation[],
    weeks: [
      { label: "3 weeks ago", savedKg: 1.8, wastedKg: 2.1 },
      { label: "2 weeks ago", savedKg: 3.1, wastedKg: 1.4 },
      { label: "Last week", savedKg: 4.2, wastedKg: 0.7 },
    ] as WeekLog[],
    current: { savedKg: 0, wastedKg: 0, savedMad: 0 },
  };
}

export type FoodState = ReturnType<typeof seedState>;
