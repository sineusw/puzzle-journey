/**
 * Live game content: the shop catalog (coin + real-money prices), the 7-day
 * login calendar, rotating island events, weekly quests and rewarded videos.
 * Pure data and helpers, so the server can price checkout from the same
 * catalog the shop shows.
 */
import type { PowerId, SkinId } from "./content.ts";
import { SKINS } from "./content.ts";

export type Grant = {
  coins?: number;
  gems?: number;
  powers?: Partial<Record<PowerId, number>>;
  passes?: number;
  skin?: SkinId;
  /** Streak Shields. */
  shields?: number;
};

/* ------------------------------------------------------------------ shop */

export type ShopSection = "offers" | "boosters" | "passes" | "coins" | "gems";

export type ShopItem = {
  id: string;
  section: ShopSection;
  name: string;
  blurb: string;
  /** Icons drawn on the item card, first one biggest. */
  art: string[];
  /** Big quantity text on the card ("×3", "1,200"). */
  qty?: string;
  /** In-game price, if it can be bought with coins. */
  coins?: number;
  /** In-game price in gems (currency packs). */
  gems?: number;
  /** Real-money price in US dollars. */
  usd?: number;
  grant: Grant;
  tag?: string;
  /** Can only be bought once (starter offer). */
  once?: boolean;
};

export const SHOP: ShopItem[] = [
  {
    id: "starter",
    section: "offers",
    name: "Starter Chest",
    blurb: "2,500 Jungle Coins, 120 gems, 3 of every booster and 2 Continue Passes.",
    art: ["/icons/gift.webp", "/icons/coin.webp", "/icons/gem.webp"],
    usd: 1.99,
    grant: { coins: 2500, gems: 120, powers: { hammer: 3, refresh: 3, bomb: 3, freeze: 3 }, passes: 2 },
    tag: "80% OFF · One time",
    once: true,
  },
  {
    id: "treasure",
    section: "offers",
    name: "Island Treasure",
    blurb: "15,000 Jungle Coins, 600 gems, 10 of every booster and 10 Continue Passes.",
    art: ["/icons/gem.webp", "/icons/coin.webp", "/icons/gift.webp"],
    usd: 9.99,
    grant: { coins: 15000, gems: 600, powers: { hammer: 10, refresh: 10, bomb: 10, freeze: 10 }, passes: 10 },
    tag: "Best value",
  },
  { id: "hammer3", section: "boosters", name: "Hammer", blurb: "Smash any one block.", art: ["/icons/hammer.webp"], qty: "×3", coins: 450, usd: 0.99, grant: { powers: { hammer: 3 } } },
  { id: "refresh3", section: "boosters", name: "Reroll", blurb: "Swap your three pieces for new ones.", art: ["/icons/refresh.webp"], qty: "×3", coins: 400, usd: 0.99, grant: { powers: { refresh: 3 } } },
  { id: "bomb3", section: "boosters", name: "Bomb", blurb: "Blast a 3×3 area clean.", art: ["/icons/bomb.webp"], qty: "×3", coins: 700, usd: 1.49, grant: { powers: { bomb: 3 } } },
  { id: "freeze3", section: "boosters", name: "Frost", blurb: "Shields your combo for two drops.", art: ["/icons/frost.webp"], qty: "×3", coins: 550, usd: 0.99, grant: { powers: { freeze: 3 } } },
  {
    id: "crate",
    section: "boosters",
    name: "Booster Crate",
    blurb: "5 of every booster.",
    art: ["/icons/hammer.webp", "/icons/bomb.webp", "/icons/refresh.webp", "/icons/frost.webp"],
    qty: "×20",
    coins: 3000,
    usd: 3.99,
    grant: { powers: { hammer: 5, refresh: 5, bomb: 5, freeze: 5 } },
    tag: "Popular",
  },
  { id: "shield1", section: "passes", name: "Streak Shield", blurb: "Spend it before a level: lose that level and keep your win streak.", art: ["/icons/shield.svg"], qty: "×1", coins: 1500, grant: { shields: 1 } },
  { id: "pass1", section: "passes", name: "Continue Pass", blurb: "Keep going after you run out of room, with easier blocks.", art: ["/icons/refresh.webp"], qty: "×1", coins: 900, usd: 0.99, grant: { passes: 1 } },
  { id: "pass5", section: "passes", name: "Continue Passes", blurb: "Five continues, each with easier blocks after.", art: ["/icons/refresh.webp"], qty: "×5", coins: 4000, usd: 3.99, grant: { passes: 5 }, tag: "Save 20%" },
  { id: "coins1", section: "coins", name: "Pile of Jungle Coins", blurb: "", art: ["/icons/coin.webp"], qty: "1,200", gems: 60, usd: 0.99, grant: { coins: 1200 } },
  { id: "coins2", section: "coins", name: "Bag of Jungle Coins", blurb: "", art: ["/icons/coin.webp", "/icons/coin.webp"], qty: "6,500", gems: 300, usd: 4.99, grant: { coins: 6500 }, tag: "Popular" },
  { id: "coins3", section: "coins", name: "Chest of Jungle Coins", blurb: "", art: ["/icons/coin.webp", "/icons/coin.webp", "/icons/coin.webp"], qty: "15,000", gems: 650, usd: 9.99, grant: { coins: 15000 }, tag: "Best value" },
  { id: "gems1", section: "gems", name: "Handful of Gems", blurb: "", art: ["/icons/gem.webp"], qty: "120", coins: 3000, usd: 1.99, grant: { gems: 120 } },
  { id: "gems2", section: "gems", name: "Pouch of Gems", blurb: "", art: ["/icons/gem.webp", "/icons/gem.webp"], qty: "650", coins: 16000, usd: 9.99, grant: { gems: 650 }, tag: "Popular" },
  { id: "gems3", section: "gems", name: "Vault of Gems", blurb: "", art: ["/icons/gem.webp", "/icons/gem.webp", "/icons/gem.webp"], qty: "1,500", coins: 36000, usd: 19.99, grant: { gems: 1500 }, tag: "Best value" },
];

/** Everything that can be paid for with real money: shop items and skins. */
export function moneyPrice(sku: string): { usd: number; name: string; grant: Grant } | null {
  const item = SHOP.find((i) => i.id === sku);
  if (item?.usd) return { usd: item.usd, name: item.name + (item.qty ? ` ${item.qty}` : ""), grant: item.grant };
  // Piggy bank: the coins inside are paid out when the purchase completes.
  if (sku === "piggy") return { usd: PIGGY_USD, name: "Piggy Bank", grant: {} };
  if (sku.startsWith("skin:")) {
    const skin = SKINS.find((s) => s.id === sku.slice(5));
    if (skin?.usd) return { usd: skin.usd, name: `${skin.name} block skin`, grant: { skin: skin.id } };
  }
  return null;
}

export function usd(n: number): string {
  return `$${n.toFixed(2)}`;
}

/* ------------------------------------------------------------- live state */

export type Live = {
  ownedSkins: SkinId[];
  passes: number;
  /** One-time offers already bought. */
  bought: string[];
  /** Checkout sessions already paid out (never pay one twice). */
  paid: string[];
  /** 7-day login calendar: days claimed this cycle (0–7) and the last claim day. */
  calendar: { claimed: number; last: string };
  /** Current event and its progress. */
  event: { id: string; pts: number; claimed: number[] };
  /** Weekly quests. */
  weekly: { week: string; prog: Record<string, number>; claimed: string[] };
  /** Daily quest bonus chest. */
  questChest: { day: string; claimed: boolean };
  /** Rewarded videos watched today. */
  ads: { day: string; n: number };
  /** Lucky spin: free spin used today, extra (video) spins used today. */
  spin: { day: string; free: boolean; extra: number };
  /** Bonus spins earned by winning (one every SPIN_EVERY wins) and wins toward the next. */
  earned: { spins: number; wins: number };
  /** Piggy bank: Jungle Coins saved up while playing, broken open with a purchase. */
  piggy: number;
  /** Weekly island race: this week's wins and last week's result waiting to be claimed. */
  race: { week: string; wins: number; seed: number; reward: { week: string; rank: number } | null };
  /** Island Album: stickers collected (count per sticker), pages whose prize was claimed, duplicates in a row, and the last win's drops. */
  album: Album;
};

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Monday-based week key. */
export function weekKey(d = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return `w${dayKey(x)}`;
}

export function emptyLive(): Live {
  return {
    ownedSkins: ["classic"],
    passes: 1,
    bought: [],
    paid: [],
    calendar: { claimed: 0, last: "" },
    event: { id: currentEvent().def.id, pts: 0, claimed: [] },
    weekly: { week: weekKey(), prog: {}, claimed: [] },
    questChest: { day: dayKey(), claimed: false },
    ads: { day: dayKey(), n: 0 },
    spin: { day: dayKey(), free: false, extra: 0 },
    earned: { spins: 0, wins: 0 },
    piggy: 0,
    race: { week: weekKey(), wins: 0, seed: Math.floor(Math.random() * 1e9), reward: null },
    album: { got: {}, claimed: [], dup: 0, last: [], book: false },
  };
}

/** Fill in missing fields and roll over anything whose day/week/event ended. */
export function normalizeLive(raw: Partial<Live> | undefined, now = new Date()): Live {
  const base = emptyLive();
  const l: Live = {
    ...base,
    ...raw,
    ownedSkins: Array.from(new Set(["classic" as SkinId, ...(raw?.ownedSkins ?? [])])),
    calendar: { ...base.calendar, ...raw?.calendar },
    event: { ...base.event, ...raw?.event },
    weekly: { ...base.weekly, ...raw?.weekly },
    questChest: { ...base.questChest, ...raw?.questChest },
    ads: { ...base.ads, ...raw?.ads },
    spin: { ...base.spin, ...raw?.spin },
    earned: { ...base.earned, ...raw?.earned },
    piggy: Math.max(0, Math.min(PIGGY_CAP, Number(raw?.piggy) || 0)),
    race: { ...base.race, ...raw?.race },
    album: { ...base.album, ...raw?.album, got: { ...raw?.album?.got }, claimed: [...(raw?.album?.claimed ?? [])], last: [...(raw?.album?.last ?? [])] },
  };
  if (l.race.week !== weekKey(now)) {
    // Race week over: lock in the final place so its prize can be claimed.
    const prev = l.race;
    const rank = prev.wins > 0 ? raceRank(prev, weekEnd(prev.week)) : 99;
    l.race = { week: weekKey(now), wins: 0, seed: Math.floor(Math.random() * 1e9), reward: rank <= 3 ? { week: prev.week, rank } : null };
  }
  if (l.spin.day !== dayKey(now)) l.spin = { day: dayKey(now), free: false, extra: 0 };
  const ev = currentEvent(now).def.id;
  if (l.event.id !== ev) l.event = { id: ev, pts: 0, claimed: [] };
  if (l.weekly.week !== weekKey(now)) l.weekly = { week: weekKey(now), prog: {}, claimed: [] };
  if (l.questChest.day !== dayKey(now)) l.questChest = { day: dayKey(now), claimed: false };
  if (l.ads.day !== dayKey(now)) l.ads = { day: dayKey(now), n: 0 };
  if (l.calendar.claimed >= 7 && l.calendar.last !== dayKey(now)) l.calendar = { claimed: 0, last: l.calendar.last };
  return l;
}

/* -------------------------------------------------------- daily calendar */

export const DAILY_REWARDS: Grant[] = [
  { coins: 150 },
  { powers: { hammer: 1 } },
  { gems: 25 },
  { coins: 400 },
  { powers: { bomb: 1 } },
  { passes: 1, coins: 300 },
  { coins: 1500, gems: 80, powers: { hammer: 1, bomb: 1 } },
];

export function calendarReady(l: Live, now = new Date()): boolean {
  return l.calendar.last !== dayKey(now) && l.calendar.claimed < 7;
}

/* ----------------------------------------------------------------- events */

export type EventSource = "lines" | "specials" | "score" | "combo";

export type EventDef = {
  id: string;
  name: string;
  blurb: string;
  unit: string;
  token: string;
  source: EventSource;
  /** Gradient for the event banner. */
  colors: [string, string];
};

export const EVENTS: EventDef[] = [
  { id: "lantern", name: "Lantern Festival", blurb: "Every line you clear lights a lantern.", unit: "lanterns", token: "🏮", source: "lines", colors: ["#ff7a3c", "#7a1f6b"] },
  { id: "treasure", name: "Treasure Dive", blurb: "Set off bombs, arrows and star blocks to find pearls.", unit: "pearls", token: "🦪", source: "specials", colors: ["#2ad0e8", "#1b2f8a"] },
  { id: "tiki", name: "Tiki Score Rush", blurb: "Every 100 points carves a tiki.", unit: "tikis", token: "🗿", source: "score", colors: ["#ffc93c", "#9a3d12"] },
  { id: "coconut", name: "Coconut Combo Cup", blurb: "Each combo step knocks down a coconut.", unit: "coconuts", token: "🥥", source: "combo", colors: ["#6fe05a", "#145a3a"] },
];

/** Each event runs for 3 days; they rotate forever. */
const EVENT_DAYS = 3;
const DAY = 86400000;

export function currentEvent(now = new Date()): { def: EventDef; endsAt: number; next: EventDef } {
  const local = now.getTime() - now.getTimezoneOffset() * 60000;
  const day = Math.floor(local / DAY);
  const slot = Math.floor(day / EVENT_DAYS);
  const def = EVENTS[slot % EVENTS.length]!;
  const next = EVENTS[(slot + 1) % EVENTS.length]!;
  const endsLocal = (slot + 1) * EVENT_DAYS * DAY;
  return { def, next, endsAt: endsLocal + now.getTimezoneOffset() * 60000 };
}

export const EVENT_TIERS: Array<{ pts: number; grant: Grant }> = [
  { pts: 15, grant: { coins: 200 } },
  { pts: 40, grant: { powers: { hammer: 1 } } },
  { pts: 80, grant: { gems: 30 } },
  { pts: 130, grant: { passes: 1 } },
  { pts: 200, grant: { coins: 1000, gems: 60, powers: { bomb: 1 } } },
];

/** Event points earned by one move. */
export function eventPoints(source: EventSource, move: { lines: number; specials: number; gained: number; combo: number }): number {
  if (source === "lines") return move.lines;
  if (source === "specials") return move.specials * 3;
  if (source === "score") return Math.floor(move.gained / 100);
  return move.combo >= 2 ? move.combo - 1 : 0;
}

/* --------------------------------------------------------- weekly quests */

export type WeeklyDef = { id: string; title: string; blurb: string; target: number; grant: Grant };

export const WEEKLY: WeeklyDef[] = [
  { id: "lines", title: "Line Legend", blurb: "Clear 150 lines this week.", target: 150, grant: { coins: 800, gems: 40 } },
  { id: "wins", title: "Island Hopper", blurb: "Win 10 levels this week.", target: 10, grant: { coins: 600, passes: 1 } },
  { id: "specials", title: "Demolition Crew", blurb: "Set off 25 bombs, arrows or star blocks.", target: 25, grant: { powers: { bomb: 1, hammer: 1 } } },
  { id: "combos", title: "Combo King", blurb: "Hit a x3 combo or better 15 times.", target: 15, grant: { gems: 60 } },
];

export const QUEST_CHEST: Grant = { coins: 400, passes: 1 };

/* --------------------------------------------------------------- videos */

/** Rewarded videos a player can watch per day (free coins in the shop). */
export const AD_DAILY_CAP = 6;
export const AD_COINS = 150;

/* ------------------------------------------------------------ lucky spin */

export const SPIN_EXTRA_PER_DAY = 2;

export const SPIN_PRIZES: Array<{ grant: Grant; weight: number; label: string; color: string }> = [
  { grant: { coins: 100 }, weight: 24, label: "100", color: "#ffc93c" },
  { grant: { powers: { hammer: 1 } }, weight: 7, label: "Hammer", color: "#ff6b8a" },
  { grant: { coins: 250 }, weight: 16, label: "250", color: "#5fd2ff" },
  { grant: { gems: 15 }, weight: 12, label: "15", color: "#c26bff" },
  { grant: { powers: { bomb: 1 } }, weight: 5, label: "Bomb", color: "#6fe05a" },
  { grant: { passes: 1 }, weight: 8, label: "Pass", color: "#ff9a3c" },
  { grant: { coins: 1000 }, weight: 7, label: "1,000", color: "#4f8bff" },
  { grant: { gems: 100 }, weight: 2, label: "JACKPOT", color: "#ff3c5f" },
];

export function rollSpin(rnd = Math.random): number {
  const total = SPIN_PRIZES.reduce((a, p) => a + p.weight, 0);
  let x = rnd() * total;
  for (let i = 0; i < SPIN_PRIZES.length; i++) {
    x -= SPIN_PRIZES[i]!.weight;
    if (x < 0) return i;
  }
  return 0;
}

/* ---------------------------------------------------------------- grants */

const POWER_NAME: Record<PowerId, string> = { hammer: "Hammer", refresh: "Reroll", bomb: "Bomb", freeze: "Frost", laser: "Laser", cross: "Cross Blast", paint: "Color Clear" };

/** Short chips describing a reward: ["200 coins", "2 Hammer"]. */
export function grantParts(g: Grant): Array<{ icon: string; text: string }> {
  const out: Array<{ icon: string; text: string }> = [];
  if (g.coins) out.push({ icon: "/icons/coin.webp", text: g.coins.toLocaleString("en-US") });
  if (g.gems) out.push({ icon: "/icons/gem.webp", text: g.gems.toLocaleString("en-US") });
  for (const [k, n] of Object.entries(g.powers ?? {}) as Array<[PowerId, number]>) {
    if (n) out.push({ icon: `/icons/${({ freeze: "frost", laser: "hammer", cross: "bomb", paint: "refresh" } as Record<string, string>)[k] ?? k}.webp`, text: `${n} ${POWER_NAME[k]}` });
  }
  if (g.passes) out.push({ icon: "/icons/refresh.webp", text: `${g.passes} Continue Pass${g.passes > 1 ? "es" : ""}` });
  if (g.shields) out.push({ icon: "/icons/shield.svg", text: `${g.shields} Streak Shield${g.shields > 1 ? "s" : ""}` });
  if (g.skin) out.push({ icon: "/icons/skins.webp", text: `${SKINS.find((s) => s.id === g.skin)?.name ?? "New"} skin` });
  return out;
}

export function grantText(g: Grant): string {
  return grantParts(g)
    .map((p) => (p.icon.includes("coin") ? `${p.text} Jungle Coins` : p.icon.includes("gem") ? `${p.text} gems` : p.text))
    .join(", ");
}


/* ------------------------------------------------------- earned spins */

/** Every this many level wins earns a bonus spin of the Lucky Wheel. */
export const SPIN_EVERY = 3;

/* ----------------------------------------------------------- piggy bank */

export const PIGGY_CAP = 8000;
/** The piggy can be broken once it holds at least this many coins. */
export const PIGGY_MIN = 1500;
export const PIGGY_USD = 1.99;
/** Coins dropped in the piggy for a level win (more for stars). */
export function piggyDrop(stars: number): number {
  return 90 + stars * 40;
}

/* ---------------------------------------------------------- island race */

export const RACE_SIZE = 20;
export const RACE_PRIZES: Grant[] = [
  { coins: 3000, gems: 120, powers: { bomb: 2 } },
  { coins: 1500, gems: 60, powers: { hammer: 2 } },
  { coins: 800, gems: 30 },
];
const RACER_NAMES = [
  "CocoLoco", "TikiTom", "MangoMia", "Jungle Jay", "PalmPilot", "Reef Rae", "Lagoon Leo", "Tucan Tia", "BananaBo",
  "Kiki", "Vine Vince", "Sandy", "Island Ike", "Papaya Pam", "Drift Dee", "Monkey Max", "Shell Shay", "Tide Ty", "Luau Lou",
  "Bongo", "Nala", "Zuri", "Koa", "Mahina", "Rio", "Sunny", "Kai B.", "Lani", "Pono",
];
const AVATARS = ["🐒", "🦜", "🐢", "🦩", "🐸", "🦀", "🐬", "🦎", "🐯", "🦥", "🐙", "🐨"];

function rng32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weekStart(week: string): Date {
  const [y, m, d] = week.slice(1).split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}
export function weekEnd(week: string): Date {
  const s = weekStart(week);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7);
}

export type Racer = { name: string; avatar: string; wins: number; me: boolean };

/** Everyone in this week's race, best first. Rivals win at their own steady pace through the week. */
export function raceStandings(race: Live["race"], now = new Date()): Racer[] {
  const r = rng32(race.seed);
  const start = weekStart(race.week).getTime();
  const days = Math.max(0, Math.min(7, (now.getTime() - start) / 86_400_000));
  const names = [...RACER_NAMES].sort(() => r() - 0.5);
  const rivals: Racer[] = Array.from({ length: RACE_SIZE - 1 }, (_, i) => {
    const pace = 0.6 + r() * (i < 3 ? 7.5 : 4.5); // a few fast racers keep the top spots exciting
    const wobble = Math.sin(days * (1 + r()) + r() * 6) * 0.6;
    return { name: names[i % names.length]!, avatar: AVATARS[Math.floor(r() * AVATARS.length)]!, wins: Math.max(0, Math.floor(days * pace + wobble)), me: false };
  });
  return [...rivals, { name: "You", avatar: "⭐", wins: race.wins, me: true }].sort((a, b) => b.wins - a.wins || (a.me ? -1 : b.me ? 1 : 0));
}

export function raceRank(race: Live["race"], now = new Date()): number {
  return raceStandings(race, now).findIndex((x) => x.me) + 1;
}

/* ------------------------------------------------------- island album */

export type Album = { got: Record<string, number>; claimed: number[]; dup: number; last: AlbumDrop[]; book: boolean };
export type AlbumDrop = { id: string; isNew: boolean; page: number; coins: number };
export type AlbumPage = { name: string; stickers: Array<{ id: string; name: string }> };

/** Four pages of nine stickers. Every level won drops one (two for a 3-star win). */
export const ALBUM: AlbumPage[] = [
  { name: "Sunny Beach", stickers: [["🏖️", "Beach Day"], ["🐚", "Seashell"], ["🦀", "Crab"], ["🌴", "Palm Tree"], ["🥥", "Coconut"], ["🏄", "Surfer"], ["⛱️", "Umbrella"], ["🍹", "Island Drink"], ["🌅", "Sunset"]] },
  { name: "Wild Jungle", stickers: [["🐒", "Monkey"], ["🦜", "Parrot"], ["🐍", "Snake"], ["🍌", "Banana"], ["🦋", "Butterfly"], ["🐸", "Tree Frog"], ["🌺", "Hibiscus"], ["🐆", "Jaguar"], ["🦥", "Sloth"]] },
  { name: "Coral Reef", stickers: [["🐠", "Clownfish"], ["🐙", "Octopus"], ["🐢", "Sea Turtle"], ["🐬", "Dolphin"], ["🦈", "Shark"], ["🪸", "Coral"], ["🐡", "Pufferfish"], ["🦑", "Squid"], ["🐋", "Whale"]] },
  { name: "Volcano Peak", stickers: [["🌋", "Volcano"], ["🔥", "Lava"], ["🗿", "Stone Head"], ["💎", "Gem"], ["🗺️", "Treasure Map"], ["🧭", "Compass"], ["⚱️", "Old Urn"], ["🏴‍☠️", "Pirate Flag"], ["👑", "Lost Crown"]] },
].map((p) => ({ name: p.name, stickers: p.stickers.map(([id, name]) => ({ id: id!, name: name! })) }));

export const ALBUM_PAGE_PRIZE: Grant = { coins: 500, gems: 20 };
export const ALBUM_BOOK_PRIZE: Grant = { coins: 2000, gems: 100 };
export const ALBUM_DUP_COINS = 10;
export const ALBUM_DONE_COINS = 25;

export function albumHave(a: Album, page: number): number {
  return ALBUM[page]!.stickers.filter((s) => a.got[s.id]).length;
}
export function albumCount(a: Album): number {
  return ALBUM.reduce((n, _, i) => n + albumHave(a, i), 0);
}
export const ALBUM_TOTAL = ALBUM.reduce((n, p) => n + p.stickers.length, 0);
export function albumReady(a: Album): boolean {
  return ALBUM.some((p, i) => albumHave(a, i) >= p.stickers.length && !a.claimed.includes(i));
}
export function stickerName(id: string): string {
  for (const p of ALBUM) for (const s of p.stickers) if (s.id === id) return s.name;
  return id;
}

/**
 * Drop `count` stickers from the first page that isn't full. Duplicates pay ALBUM_DUP_COINS and
 * never come more than twice in a row; once the whole album is full every drop pays ALBUM_DONE_COINS.
 */
export function albumDrop(a: Album, count: number, rnd = Math.random): { album: Album; coins: number } {
  const got = { ...a.got };
  let dup = a.dup;
  let coins = 0;
  const last: AlbumDrop[] = [];
  for (let k = 0; k < count; k++) {
    const page = ALBUM.findIndex((p) => p.stickers.some((s) => !got[s.id]));
    if (page < 0) {
      coins += ALBUM_DONE_COINS;
      last.push({ id: "", isNew: false, page: -1, coins: ALBUM_DONE_COINS });
      continue;
    }
    const all = ALBUM[page]!.stickers;
    const pool = dup >= 2 ? all.filter((s) => !got[s.id]) : all;
    const pickS = pool[Math.floor(rnd() * pool.length)] ?? pool[0]!;
    const isNew = !got[pickS.id];
    got[pickS.id] = (got[pickS.id] ?? 0) + 1;
    dup = isNew ? 0 : dup + 1;
    const c = isNew ? 0 : ALBUM_DUP_COINS;
    coins += c;
    last.push({ id: pickS.id, isNew, page, coins: c });
  }
  return { album: { ...a, got, dup, last }, coins };
}
