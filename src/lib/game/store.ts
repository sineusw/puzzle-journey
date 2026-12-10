import { create } from "zustand";
import {
  applyFreeze,
  bombCell,
  praiseFor,
  continueMatch,
  hammerCell,
  laserCell,
  crossCell,
  paintCell,
  newGoalMatch,
  newLevelMatch,
  newSandboxMatch,
  placePiece,
  refreshTray,
  sanitizeMatch,
  PLAIN_FEATURES,
  COMBO_WINDOW,
  type Cell,
  type ColorId,
  type Match,
  type BonusId,
  newDailyMatch,
  dailyNumber,
  emptyBoard,

  CURRENT_DEAL_RULES,
} from "./engine";
import {
  ADVENTURE,
  CHALLENGES,
  CLASSIC,
  CONTINUE_COST, coinContinueCost,
  QUESTS,
  SKINS,
  adventureFeatures,
  goalLabel,
  levelTension,
  starsFor,
  xpForLevel,
  type PowerId,
  type SkinId,
  type UnlockId,
} from "./content";
import {
  defaultProfile,
  ensureMatch,
  firstMatch,
  loadProfile,
  saveProfile,
  type Profile,
} from "./save";
import { logEvent } from "./metrics";
import { askForReminders, clearReminders, gcSubmit, isNative, nativeBuy, nativeRestore, scheduleReminders, type Reminder } from "./native";
import * as audio from "./audio";
import { primeVoice, setVoiceEnabled, warmVoices } from "./voice";
import { addRun, awardsFor, emptyRun, percentileOf, puzzleIq, type Award, type RunStats } from "./stats.ts";
import { connectBoard, postCard, useBoard } from "./leaderboard.ts";
import { LESSONS, stepMatch, type LessonId } from "./tutorial.ts";
import { applyChallengeEvent, claimReward, settleRollover, type ChallengeEvent } from "./challenges.ts";
import { notify } from "./notices.ts";
import {
  AD_COINS,
  AD_DAILY_CAP,
  DAILY_REWARDS,
  EVENT_TIERS,
  QUEST_CHEST,
  SHOP,
  SPIN_EXTRA_PER_DAY,
  SPIN_EVERY,
  PIGGY_CAP,
  PIGGY_MIN,
  piggyDrop,
  RACE_PRIZES,
  SPIN_PRIZES,
  rollSpin,
  WEEKLY,
  calendarReady,
  currentEvent,
  dayKey,
  eventPoints,
  grantText,
  moneyPrice,
  normalizeLive,
  type Grant,
  ALBUM,
  ALBUM_BOOK_PRIZE,
  ALBUM_PAGE_PRIZE,
  albumDrop,
  albumHave,
} from "./liveops.ts";
import { showRewardedVideo } from "./ads.ts";
import { startCheckout } from "./payments.ts";
import { newRankedMatch } from "./ranked.ts";
import { cheer } from "./voice";
import {
  applyVisitorAction,
  nextVisitAt,
  pickMood,
  planVisitor,
  VISITOR_IDS,
  type VisitorEvent,
  type VisitorId,
} from "./visitors";

export const CHEST_SIZE = 5;
const RESET_BACKUP_KEY = "puzzle-journey-reset-backup";
let resetBackup: Profile | null = null;

export type Tab = "lobby" | "home" | "adventure" | "challenges" | "ranks" | "skins" | "more";
export type Panel =
  | null
  | "race"
  | "album"
  | "piggy"
  | "shop"
  | "quests"
  | "daily"
  | "events"
  | "map"
  | "settings"
  | "how"
  | "over"
  | "won"
  | "levelup"
  | "intro"
  | "spin"
  | "coins"
  | "gems"
  | "level"
  | "reset";

export type FlashCell = { r: number; c: number; cell: Cell };
export type LandedCell = { r: number; c: number };

/**
 * Everything the board's effect layer needs to animate one move, delivered
 * in a single store update so a placement costs one render, not five.
 */
export type BoardFx = {
  id: number;
  /** Cells that just received a block (landing bounce). */
  landed: LandedCell[];
  /** Cells removed by this move, with what was in them (burst animation). */
  cleared: FlashCell[];
  rows: number[];
  cols: number[];
  /** Where the effects radiate from. */
  origin: { r: number; c: number };
  gained: number;
  combo: number;
  praise: string | null;
  perfect: boolean;
  shake: boolean;
  /** Cells in the placed piece (for the landing sound). */
  placedCells: number;
  /** Special-block blasts in this clear (for their own sounds). */
  special: "bomb" | "rocket" | "blast" | null;
  /** Goal milestone reached by this move. */
  milestone: "half" | "almost" | null;
  /** This move beat the player's previous best score. */
  newBest: boolean;
  /** The next move is the last chance to keep the combo alive. */
  comboWarning: boolean;
  /** Special blocks that went off (for their beams). */
  fired?: Array<{ r: number; c: number; sp: "bomb" | "rocketH" | "rocketV" | "blast" }>;
  /** A one-line explanation, shown the first time each special fires in a run. */
  caption?: string | null;
  /** A power-up just used (its own big effect). */
  power?: "hammer" | "bomb" | "refresh" | "freeze" | null;
  /** A color pop (star block or Pip's paint): which color and how many. */
  swept?: { color: ColorId; count: number } | null;
  /** Lines a special emptied that count toward "Clear N lines". */
  zapLines?: number;
  /** A star block that paid out on drop (sparkle + "+50 ★"). */
  star?: { r: number; c: number; gold: boolean; bonus: number } | null;
  /** Level won: play the island finale (leftover blocks burst for coins). */
  finale?: { bonus: number };
};

/** What each special block did, in plain words. */
export const SPECIAL_CAPTION: Record<"bomb" | "rocketH" | "rocketV" | "blast", string> = {
  rocketV: "ZAP! ↕ The arrow cleared its whole up-and-down line.",
  rocketH: "ZAP! ↔ The arrow cleared its whole side-to-side line.",
  bomb: "BOOM! The bomb cleared the blocks all around it.",
  blast: "WOW! The golden block cleared the whole board.",
};

/** What the results screen shows about the run that just ended. */
export type RunResult = {
  iq: number;
  /** Percentile vs. scores on the board (or the player's own games). */
  pct: number | null;
  versus: "players" | "your games";
  awards: Award[];
  run: RunStats;
  /** Win-streak outcome of this run (campaign levels only). */
  streak?: StreakOutcome;
};

export type StreakOutcome = {
  now: number;
  best: number;
  /** Streak that just ended on this loss (0 if none ended). */
  lost: number;
  /** A Streak Shield kept the streak alive. */
  shielded?: boolean;
  /** Reward line for hitting a milestone (3, 5, 10, 25 wins). */
  milestone?: string;
};

/** Win-streak milestones and what they pay, once each time a streak reaches them. */
export const STREAK_MILESTONES: Record<number, { coins: number; gems: number; shields: number; power?: PowerId; label: string }> = {
  3: { coins: 100, gems: 0, shields: 0, power: "hammer", label: "+1 Hammer · +100 coins" },
  5: { coins: 200, gems: 5, shields: 1, label: "+1 Streak Shield · +200 coins" },
  10: { coins: 400, gems: 15, shields: 2, label: "+2 Streak Shields · +400 coins · +15 gems" },
  25: { coins: 1000, gems: 40, shields: 3, label: "+3 Streak Shields · +1,000 coins · +40 gems" },
};

/** Per-run flags so each milestone is celebrated once. */
type RunFlags = { half: boolean; almost: boolean; newBest: boolean; bestAtStart: number; explained?: string[] };

type GameStore = {
  ready: boolean;
  started: boolean;
  tab: Tab;
  panel: Panel;
  profile: Profile;
  match: Match;
  selected: number | null;
  targeting: PowerId | null;
  fx: BoardFx | null;
  run: RunFlags;
  runStats: RunStats;
  lastResult: RunResult | null;
  toast: string | null;
  levelUpTo: number | null;
  /** The Adventure unlock being introduced on the "New!" card. */
  introUnlock: UnlockId | null;
  /** Collect a finished challenge's coins and gems. */
  claimChallenge: (id: string) => void;
  /** Start a new day/week and pay out rewards left unclaimed from the old one. */
  settleChallenges: () => void;
  /** Banner shown when a run starts ("Island 5 · Lanterns"). */
  runBanner: { id: number; title: string; sub: string } | null;
  /** The hands-on tutorial in progress (the real game waits in `saved`). */
  tutorial: { lesson: LessonId; index: number; phase: "intro" | "play" | "praise" | "done"; saved: Match } | null;
  /** Open a lesson; `welcome` shows the Start / Skip screen first. */
  startTutorial: (lesson: LessonId, welcome?: boolean) => void;
  /** Welcome screen → first move. */
  beginTutorial: () => void;
  /** "Tutorial complete" screen → back to the real game. */
  finishTutorial: () => void;
  /** Leave the tutorial now (Skip) and go back to the real game. */
  skipTutorial: () => void;
  visitorBusy: boolean;
  visitorEvent: VisitorEvent | null;
  visitorApplied: boolean;
  /** Board cells hidden while a visitor carries a copy of their block. */
  visitorHide: string[];
  pointerBusy: boolean;
  visitorLast: VisitorId | null;
  visitorNextAt: number;
  /** The treasure chest that opened on the last win, for the results screen. */
  chestOpened: { coins: number; gems: number } | null;
  visitorSeen: Partial<Record<VisitorId, number>>;
  /** Visitor just introduced by this island: arrives first, and early. */
  visitorFeatured: VisitorId | null;
  hydrate: () => void;
  persist: () => void;
  start: () => void;
  setTab: (tab: Tab) => void;
  setPanel: (panel: Panel) => void;
  selectPiece: (index: number | null) => void;
  tryPlace: (trayIndex: number, row: number, col: number) => boolean;
  armPower: (id: PowerId) => void;
  usePowerOnCell: (row: number, col: number) => boolean;
  cancelTarget: () => void;
  /** Play the current mode again (same level, or a fresh Sandbox run). */
  newGame: () => void;
  startAdventure: (levelId: number) => void;
  startClassic: (levelId: number) => void;
  startSandbox: () => void;
  /** Start a Sandbox run dealt from a server seed; its score is verified when it ends. */
  startRanked: () => Promise<boolean>;
  startDaily: () => void;
  startChallenge: (id: string) => void;
  continueRun: () => void;
  claimDaily: () => void;
  claimQuest: (id: (typeof QUESTS)[number]["id"]) => void;
  buy: (itemId: string) => void;
  /** Buy a shop item with coins or gems. */
  buyItem: (itemId: string) => void;
  /** Buy a shop item or skin ("skin:<id>") with real money. */
  buyMoney: (sku: string) => Promise<void>;
  restorePurchases: () => Promise<void>;
  /** Pay out a confirmed real-money checkout. */
  grantPaid: (sku: string, sessionId: string) => void;
  buySkin: (skin: SkinId) => void;
  setSkin: (skin: SkinId) => void;
  claimCalendar: () => void;
  claimEventTier: (index: number) => void;
  claimWeekly: (id: string) => void;
  claimQuestChest: () => void;
  /** Spin the lucky wheel (free once a day, or by video). Returns the prize index. */
  spinWheel: (how: "free" | "video" | "earned") => Promise<number | null>;
  /** Collect last week's island race prize. */
  claimRace: () => void;
  claimAlbumPage: (page: number) => void;
  /** Break the piggy bank open (a purchase). */
  breakPiggy: () => void;
  /** Free coins for watching a video. */
  watchForCoins: () => Promise<void>;
  /** Keep a lost run going: by video (once per run), Continue Pass, or gems. */
  continueWith: (how: "video" | "pass" | "gems" | "coins") => Promise<void>;
  /** Jungle Coin continues used this run: { run start, count }. */
  coinContinues: { run: number; n: number };
  /** Run (by start time) that already used its one video continue. */
  videoContinueRun: number;
  /** A rewarded video is playing. */
  videoBusy: boolean;
  /** The player chose to spend a Streak Shield on the next level they start. */
  shieldArmed: boolean;
  toggleShield: () => void;
  toggleSetting: (key: "sfx" | "music" | "shake" | "voice" | "streakNudges") => void;
  /** Mark a one-time tip (e.g. a special block's explanation) as read. */
  dismissTip: (key: string) => void;
  resetProgress: () => void;
  undoReset: () => void;
  /** A reset just happened and can still be undone. */
  canUndoReset: boolean;
  dismissLevelUp: () => void;
  setToast: (msg: string | null) => void;
  setPointerBusy: (busy: boolean) => void;
  maybeVisitor: () => void;
  summonVisitor: (id: VisitorId) => boolean;
  commitVisitor: () => void;
  /** Bumped to fast-forward the current visit (its change still lands). */
  visitorSkip: number;
  skipVisitor: () => void;
  endVisitor: () => void;
  setVisitorHide: (cells: string[]) => void;
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let fxSeq = 1;
let visitSeq = 1;

/**
 * Save after the player pauses, when the phone is idle, so writing the save
 * never lands in the same frame as an animation.
 */
function persistSoon(get: () => GameStore): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => get().persist(), { timeout: 2000 });
    else get().persist();
  }, 700);
}

function centerOf(cells: Array<{ r: number; c: number }>, fallback: { r: number; c: number }): { r: number; c: number } {
  if (!cells.length) return fallback;
  return {
    r: cells.reduce((n, x) => n + x.r, 0) / cells.length,
    c: cells.reduce((n, x) => n + x.c, 0) / cells.length,
  };
}

/** Cells that were filled in `before` and are empty in `after`. */
function removedCells(before: Cell[][], after: Cell[][]): FlashCell[] {
  const out: FlashCell[] = [];
  before.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.t !== "e" && after[r]?.[c]?.t === "e") out.push({ r, c, cell: { ...cell } });
    }),
  );
  return out;
}

/**
 * Feed one moment into the challenge board. Completed challenges pay out
 * right away, pop a quick notice, and are shared on the leaderboard card.
 */
/** Roll the challenge board over, paying any unclaimed rewards from the ended period. */
function settleProfileChallenges(profile: Profile): Profile {
  const { state, owed } = settleRollover(profile.challenges);
  if (state === profile.challenges) return profile;
  if (owed.count) {
    notify({
      icon: "🎁",
      title: owed.count === 1 ? "Unclaimed reward added" : `${owed.count} unclaimed rewards added`,
      sub: `+${owed.coins} coins, +${owed.gems} gems from last time`,
      tone: "win",
    });
  }
  return { ...profile, coins: profile.coins + owed.coins, gems: profile.gems + owed.gems, challenges: state };
}

function trackChallenges(profile: Profile, ev: ChallengeEvent): Profile {
  profile = settleProfileChallenges(profile);
  const { state, completed } = applyChallengeEvent(profile.challenges, ev);
  let p: Profile = { ...profile, challenges: state };
  if (!completed.length) return p;
  for (const c of completed) {
    notify({ icon: c.icon, title: `${c.title} complete!`, sub: `Tap to claim +${c.reward.coins} coins`, tone: "win", action: "challenges" });
  }
  audio.feelMilestone();
  audio.feelCoins(3);
  const n = state.done.filter((id) => id.startsWith("d-")).length;
  const w = state.done.filter((id) => id.startsWith("w-")).length;
  const recent = [...(p.card.recent ?? []), ...completed.map((c) => ({ t: c.title, icon: c.icon, at: Date.now() }))].slice(-6);
  const card = { ...p.card, ch: { day: state.day, n, week: state.week, w }, recent, updatedAt: Date.now() };
  p = { ...p, card };
  void postCard(card);
  return p;
}

/** Add a reward to the profile. */
export function applyGrant(profile: Profile, g: Grant): Profile {
  const powerups = { ...profile.powerups };
  for (const [k, n] of Object.entries(g.powers ?? {}) as Array<[PowerId, number]>) powerups[k] = (powerups[k] ?? 0) + (n ?? 0);
  const owned = g.skin && !profile.live.ownedSkins.includes(g.skin) ? [...profile.live.ownedSkins, g.skin] : profile.live.ownedSkins;
  return {
    ...profile,
    coins: profile.coins + (g.coins ?? 0),
    gems: profile.gems + (g.gems ?? 0),
    powerups,
    live: { ...profile.live, passes: profile.live.passes + (g.passes ?? 0), ownedSkins: owned },
    streakShields: profile.streakShields + (g.shields ?? 0),
  };
}

/** Event points and weekly quest progress from one move. */
function trackLive(profile: Profile, move: { lines: number; specials: number; gained: number; combo: number; wins: number }): Profile {
  const live = normalizeLive(profile.live);
  const ev = currentEvent().def;
  const pts = eventPoints(ev.source, move);
  const prog = { ...live.weekly.prog };
  prog.lines = (prog.lines ?? 0) + move.lines;
  prog.wins = (prog.wins ?? 0) + move.wins;
  prog.specials = (prog.specials ?? 0) + move.specials;
  if (move.combo >= 3) prog.combos = (prog.combos ?? 0) + 1;
  return { ...profile, live: { ...live, event: { ...live.event, pts: live.event.pts + pts }, weekly: { ...live.weekly, prog } } };
}

function applyQuestScore(profile: Profile, match: Match, powersUsed = 0): Profile {
  const q = { ...profile.quests };
  q.lines = { ...q.lines, value: Math.max(q.lines.value, match.lines) };
  q.score = { ...q.score, value: Math.max(q.score.value, match.score) };
  q.combo = { ...q.combo, value: Math.max(q.combo.value, match.bestCombo) };
  if (powersUsed) q.powers = { ...q.powers, value: q.powers.value + powersUsed };
  return { ...profile, quests: q };
}

function grantXp(profile: Profile, xp: number): { profile: Profile; leveled: number | null } {
  let next = { ...profile, xp: profile.xp + xp };
  let leveled: number | null = null;
  while (next.xp >= xpForLevel(next.level)) {
    next = {
      ...next,
      xp: next.xp - xpForLevel(next.level),
      level: next.level + 1,
      coins: next.coins + 40 + next.level * 4,
      gems: next.gems + 3,
    };
    leveled = next.level;
  }
  return { profile: next, leveled };
}

export const useGame = create<GameStore>((set, get) => ({
  ready: true,
  started: false,
  tab: "lobby",
  panel: null,
  profile: defaultProfile(),
  match: firstMatch(),
  selected: 0,
  targeting: null,
  fx: null,
  run: { half: false, almost: false, newBest: false, bestAtStart: 0 },
  runStats: emptyRun("adventure", 1),
  lastResult: null,
  toast: null,
  videoContinueRun: 0,
  coinContinues: { run: 0, n: 0 },
  videoBusy: false,
  shieldArmed: false,
  toggleShield: () => set({ shieldArmed: !get().shieldArmed && get().profile.streakShields > 0 }),
  levelUpTo: null,
  introUnlock: null,
  tutorial: null,
  runBanner: null,
  visitorBusy: false,
  visitorEvent: null,
  visitorApplied: false,
  visitorHide: [],
  pointerBusy: false,
  visitorLast: null,
  visitorNextAt: 8,
  chestOpened: null,
  visitorSeen: {},
  visitorFeatured: null,

  hydrate: () => {
    const loaded = ensureMatch(loadProfile());
    let profile = settleProfileChallenges(loaded);
    // Welcome back: 4+ hours away earns a free bomb booster.
    const away = profile.lastActive > 0 ? Date.now() - profile.lastActive : 0;
    if (away >= 3 * 24 * 3600_000 && profile.tutorialDone) {
      // Back after 3+ days: a bigger gift and a gentler next level to get back into it.
      profile = { ...profile, coins: profile.coins + 150, powerups: { ...profile.powerups, bomb: profile.powerups.bomb + 1, hammer: profile.powerups.hammer + 1 } };
      comebackEasy = true;
      window.setTimeout(() => notify({ icon: "🎁", title: "Welcome back!", sub: "150 coins, a bomb and a hammer. Your next level is a little gentler.", tone: "win" }), 1200);
    } else if (away >= 12 * 3600_000 && profile.tutorialDone) {
      profile = { ...profile, powerups: { ...profile.powerups, bomb: profile.powerups.bomb + 1 } };
      window.setTimeout(() => notify({ icon: "🎁", title: "Welcome back!", sub: "Here's a free bomb booster.", tone: "win" }), 1200);
    }
    profile = { ...profile, lastActive: Date.now() };
    audio.setMuted(profile.settings.sfx, profile.settings.music);
    audio.bootAudio();
    if (typeof document !== "undefined" && !remindersBound) {
      remindersBound = true;
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") void scheduleReminders(buildReminders(get().profile));
        else void clearReminders();
      });
    }
    setVoiceEnabled(profile.settings.voice !== false && profile.settings.sfx);
    warmVoices();
    void connectBoard(profile.card);
    const match = sanitizeMatch(profile.match ?? firstMatch());
    set({
      ready: true,
      profile,
      match,
      started: false,
      panel: null,
      run: runFlagsFor(match, profile, true),
      runStats: { ...emptyRun(match.mode, match.levelId), resumed: match.moves > 0 },
    });
    // Rewards paid for an ended day are saved at once, so a reload can't lose them.
    if (profile.challenges !== loaded.challenges) get().persist();
    // A ranked run that ended before its result came back: send it now.
    if (match.ranked && match.over && !match.ranked.submitted && !match.ranked.void) void submitRanked(get, set);
    // A round saved after it already ended (won, or out of moves) would come back
    // with a locked tray. Start the next playable round instead.
    else if (profile.tutorialDone && (match.won || (match.over && !match.ranked))) {
      if (match.won && match.mode === "adventure" && match.levelId) get().startAdventure(Math.min(match.levelId + 1, profile.adventure.unlocked));
      else get().newGame();
      set({ tab: "lobby" });
    }
    // New (and returning) players play through the tutorial once; Skip is always there.
    if (!profile.tutorialDone) get().startTutorial("basics", true);
  },

  persist: () => {
    const { profile, match, tutorial } = get();
    saveProfile({ ...profile, lastActive: Date.now(), match: tutorial ? tutorial.saved : match });
  },

  startTutorial: (lesson, welcome = false) => {
    const steps = LESSONS[lesson];
    const { match, tutorial } = get();
    const saved = tutorial ? tutorial.saved : match;
    set({
      tutorial: { lesson, index: 0, phase: welcome ? "intro" : "play", saved },
      match: stepMatch(steps[0]!),
      panel: null,
      tab: "home",
      selected: null,
      targeting: null,
    });
  },

  beginTutorial: () => {
    const t = get().tutorial;
    if (!t || t.phase !== "intro") return;
    audio.unlockAudio();
    audio.sfxUi();
    set({ tutorial: { ...t, phase: "play" } });
  },

  finishTutorial: () => {
    const { tutorial, profile } = get();
    if (!tutorial) return;
    endTutorial(get, set, tutorial.lesson, profile);
  },

  skipTutorial: () => {
    const { tutorial, profile } = get();
    if (!tutorial) return;
    endTutorial(get, set, tutorial.lesson, profile);
  },


  start: () => {
    audio.unlockAudio();
    primeVoice();
    const { profile } = get();
    audio.setMuted(profile.settings.sfx, profile.settings.music);
    set({ started: true });
  },

  setTab: (tab) => {
    audio.sfxUi();
    set({ tab, panel: tab === "home" ? get().panel : null, targeting: null });
  },

  setPanel: (panel) => {
    if (panel) audio.sfxUi();
    const { profile } = get();
    if (panel !== "how" && (!profile.seenHowTo || !profile.seenShapesIntro)) {
      set({ panel, profile: { ...profile, seenHowTo: true, seenShapesIntro: true } });
      persistSoon(get);
      return;
    }
    set({ panel });
  },

  selectPiece: (index) => set({ selected: index, targeting: null }),

  tryPlace: (trayIndex, row, col) => {
    const { match, profile, visitorBusy, tutorial } = get();
    if (visitorBusy) return false;
    if (tutorial) return tutorialPlace(get, set, trayIndex, row, col);
    const placedPiece = match.tray[trayIndex];
    const result = placePiece(match, trayIndex, row, col);
    if (!result.ok) {
      audio.feelNope();
      return false;
    }
    let nextProfile: Profile = {
      ...profile,
      coins: profile.coins + result.coins,
      highScore: Math.max(profile.highScore, result.match.score),
      bestCombo: Math.max(profile.bestCombo, result.match.bestCombo),
    };
    const xpGain = Math.max(4, Math.floor(result.gained / 12));
    const leveled = grantXp(nextProfile, xpGain);
    nextProfile = applyQuestScore(leveled.profile, result.match);
    if (result.match.mode === "sandbox") {
      nextProfile = { ...nextProfile, sandboxBest: Math.max(nextProfile.sandboxBest, result.match.score) };
    }
    // Run stats for the results screen and leaderboard.
    const rs: RunStats = { ...get().runStats, colors: { ...get().runStats.colors }, lineTimes: [...get().runStats.lineTimes] };
    const now = Date.now();
    rs.pieces += 1;
    rs.score = result.match.score;
    rs.bestCombo = result.match.bestCombo;
    rs.perfects = result.match.perfects;
    if (result.clear) {
      const counted = result.clear.lines + (result.clear.zapLines ?? 0);
      rs.lines += counted;
      for (let i = 0; i < counted; i++) rs.lineTimes.push(now);
      for (const { cell } of result.clear.cells) {
        if (cell.t === "b" || cell.t === "s") rs.colors[cell.c] = (rs.colors[cell.c] ?? 0) + 1;
      }
    }
    // Challenges fill up from every move, in any mode.
    {
      const colors: ChallengeEvent["colors"] = {};
      for (const { cell } of result.clear?.cells ?? []) if (cell.t === "b" || cell.t === "s") colors[cell.c] = (colors[cell.c] ?? 0) + 1;
      const lines = (result.clear?.lines ?? 0) + (result.clear?.zapLines ?? 0);
      const levelWin = result.match.won && (result.match.mode === "adventure" || result.match.mode === "classic");
      nextProfile = trackChallenges(nextProfile, {
        lines,
        score_run: result.match.score,
        combo: result.match.combo,
        specials: (result.clear?.fired.length ?? 0) + (result.clear?.swept ? 1 : 0),
        perfects: result.perfect ? 1 : 0,
        multi: lines >= 2 ? 1 : 0,
        pieces: 1,
        levels: levelWin ? 1 : 0,
        stars: levelWin ? starsFor(result.match.goal, result.match.moves, result.match.mode, result.match.levelId) : 0,
        colors,
      });
      nextProfile = trackLive(nextProfile, {
        lines,
        specials: (result.clear?.fired.length ?? 0) + (result.clear?.swept ? 1 : 0) + (result.star ? 1 : 0),
        gained: result.gained,
        combo: result.match.combo,
        wins: levelWin ? 1 : 0,
      });
    }
    let lastResult = get().lastResult;
    if (result.match.won || result.match.over) {
      const finished = finishRun(rs, result.match, nextProfile);
      nextProfile = finished.profile;
      lastResult = finished.result;
      breakNudge();
      if (result.match.levelId && (result.match.mode === "adventure" || result.match.mode === "classic")) {
        logEvent("level_end", {
          mode: result.match.mode,
          level: result.match.levelId,
          won: result.match.won,
          moves: result.match.moves,
          stars: result.match.won ? starsFor(result.match.goal, result.match.moves, result.match.mode, result.match.levelId) : 0,
          tension: result.match.tension ?? null,
        });
      }
    }
    if (result.match.won) {
      const stars = starsFor(result.match.goal, result.match.moves, result.match.mode, result.match.levelId);
      const id = result.match.levelId;
      if (result.match.mode === "adventure" && id) {
        const lvl = ADVENTURE.find((l) => l.id === id);
        if (lvl) {
          const prev = nextProfile.adventure.stars[String(lvl.id)] ?? 0;
          nextProfile = {
            ...nextProfile,
            coins: nextProfile.coins + lvl.reward.coins,
            gems: nextProfile.gems + lvl.reward.gems,
            adventure: {
              unlocked: Math.max(nextProfile.adventure.unlocked, lvl.id + 1),
              stars: { ...nextProfile.adventure.stars, [String(lvl.id)]: Math.max(prev, stars) },
            },
          };
        }
      } else if (result.match.mode === "classic" && id) {
        const lvl = CLASSIC.find((l) => l.id === id);
        if (lvl) {
          const prev = nextProfile.classic.stars[String(lvl.id)] ?? 0;
          nextProfile = {
            ...nextProfile,
            coins: nextProfile.coins + lvl.reward.coins,
            gems: nextProfile.gems + lvl.reward.gems,
            classic: {
              unlocked: Math.max(nextProfile.classic.unlocked, lvl.id + 1),
              stars: { ...nextProfile.classic.stars, [String(lvl.id)]: Math.max(prev, stars) },
            },
          };
        }
      } else if (result.match.mode === "challenge" && result.match.daily) {
        // Daily puzzle: first solve of the day pays out and extends the streak.
        const day = result.match.daily;
        if (nextProfile.puzzleDay !== day) {
          const streak = nextProfile.puzzleDay === day - 1 ? nextProfile.puzzleStreak + 1 : 1;
          nextProfile = {
            ...nextProfile,
            puzzleDay: day,
            puzzleStreak: streak,
            puzzleMoves: result.match.moves,
            coins: nextProfile.coins + 100 + Math.min(10, streak) * 10,
            gems: nextProfile.gems + 5,
          };
        } else {
          nextProfile = { ...nextProfile, puzzleMoves: Math.min(nextProfile.puzzleMoves || 999, result.match.moves) };
        }
      } else if (result.match.mode === "challenge") {
        const ch = CHALLENGES.find((c) => c.goal.type === result.match.goal?.type && c.goal.value === result.match.goal.value);
        nextProfile = {
          ...nextProfile,
          coins: nextProfile.coins + (ch?.reward.coins ?? 70),
          gems: nextProfile.gems + (ch?.reward.gems ?? 5),
        };
      }
    }
    const landed = placedPiece ? placedPiece.cells.map(([dr, dc]) => ({ r: row + dr, c: col + dc })) : [];
    const clear = result.clear;
    // Milestones: celebrate each once per run.
    const run = { ...get().run };
    let milestone: BoardFx["milestone"] = null;
    const m = result.match;
    if (m.goal && !m.won) {
      const pct = m.goalProgress / m.goal.value;
      if (pct >= 0.85 && !run.almost) {
        run.almost = true;
        run.half = true;
        milestone = "almost";
      } else if (pct >= 0.5 && !run.half) {
        run.half = true;
        milestone = "half";
      }
    }
    let newBest = false;
    if (!run.newBest && run.bestAtStart > 0 && m.score > run.bestAtStart && (m.mode === "sandbox" || !m.goal)) {
      run.newBest = true;
      newBest = true;
    }
    // Explain each kind of special the first time it fires in a run.
    // (Captions turned off: players found the pop-up text annoying.)
    let caption: string | null = null;
    for (const f of [] as NonNullable<typeof clear>["fired"]) {
      const seen = run.explained ?? [];
      if (!seen.includes(f.sp)) {
        caption = SPECIAL_CAPTION[f.sp];
        run.explained = [...seen, f.sp];
        break;
      }
    }
    if (placedPiece && !nextProfile.seenShapes.includes(placedPiece.shape)) {
      nextProfile = { ...nextProfile, seenShapes: [...nextProfile.seenShapes, placedPiece.shape] };
    }
    // Treasure chest: every island or level won fills it; at CHEST_SIZE it opens.
    let chestOpened: { coins: number; gems: number } | null = null;
    if (result.match.won && (result.match.mode === "adventure" || result.match.mode === "classic")) {
      const filled = (nextProfile.chest ?? 0) + 1;
      if (filled >= CHEST_SIZE) {
        chestOpened = { coins: 300, gems: 25 };
        nextProfile = {
          ...nextProfile,
          chest: 0,
          coins: nextProfile.coins + chestOpened.coins,
          gems: nextProfile.gems + chestOpened.gems,
          powerups: { ...nextProfile.powerups, hammer: nextProfile.powerups.hammer + 1, bomb: nextProfile.powerups.bomb + 1 },
        };
      } else {
        nextProfile = { ...nextProfile, chest: filled };
      }
      if (!remindersAsked) {
        remindersAsked = true;
        window.setTimeout(() => void askForReminders(), 2500);
      }
      // Hooks that bring players back: a bonus spin every few wins, coins in the
      // piggy bank, and a win on the board in this week's island race.
      const l = normalizeLive(nextProfile.live);
      const wins = l.earned.wins + 1;
      const spinEarned = wins >= SPIN_EVERY;
      const stars = starsFor(result.match.goal, result.match.moves, result.match.mode, result.match.levelId);
      nextProfile = {
        ...nextProfile,
        live: {
          ...l,
          earned: { spins: l.earned.spins + (spinEarned ? 1 : 0), wins: spinEarned ? 0 : wins },
          piggy: Math.min(PIGGY_CAP, l.piggy + piggyDrop(stars)),
          race: { ...l.race, wins: l.race.wins + 1 },
        },
      };
      // Island Album: one sticker per win, two for 3 stars. Duplicates turn into coins.
      const drop = albumDrop(l.album, stars >= 3 ? 2 : 1);
      nextProfile = { ...nextProfile, coins: nextProfile.coins + drop.coins, live: { ...nextProfile.live, album: drop.album } };
    }
    const fx: BoardFx = {
      id: fxSeq++,
      landed,
      cleared: clear?.cells ?? [],
      rows: clear?.rows ?? [],
      cols: clear?.cols ?? [],
      origin: centerOf(landed, { r: row, c: col }),
      gained: result.gained,
      combo: result.combo,
      praise: clear ? praiseFor(clear.lines, result.perfect) : null,
      perfect: result.perfect,
      shake: Boolean(profile.settings.shake && ((clear && (clear.lines >= 1 || clear.bombs || clear.rockets || clear.blasts || result.perfect)) || result.match.over)),
      placedCells: placedPiece?.cells.length ?? 1,
      special: clear?.blasts ? "blast" : clear?.bombs ? "bomb" : clear?.rockets ? "rocket" : null,
      milestone,
      newBest,
      comboWarning: !clear && m.combo > 0 && m.sinceClear === COMBO_WINDOW - 1,
      fired: clear?.fired ?? [],
      caption: result.match.over ? "No moves!" : caption,
      swept: clear?.swept ?? null,
      zapLines: clear?.zapLines ?? 0,
      star: result.star ?? null,
    };
    // Island finale: every block left on a won board bursts for bonus coins.
    if (result.match.won) {
      const left = result.match.board.flat().filter((c) => c.t !== "e").length;
      const bonus = Math.max(5, left);
      fx.finale = { bonus };
      nextProfile = { ...nextProfile, coins: nextProfile.coins + bonus };
    }
    if (match.ranked && !match.ranked.void) {
      result.match.ranked = { ...match.ranked, moves: [...match.ranked.moves, [trayIndex, row, col]] };
    }
    set({
      match: result.match,
      profile: nextProfile,
      selected: result.match.tray.findIndex((p) => p),
      fx,
      run,
      runStats: rs,
      lastResult,
      levelUpTo: leveled.leveled,
      chestOpened,
      panel: result.match.won || result.match.over ? null : get().panel,
    });
    if (result.match.over) {
      // Stuck: a short beat (board shakes, "No moves!") before the continue offer, so it never feels abrupt.
      const overMatch = result.match;
      window.setTimeout(() => {
        if (get().match === overMatch && !get().panel) set({ panel: "over" });
      }, 800);
    }
    if (result.match.won) {
      const wonMatch = result.match;
      window.setTimeout(() => {
        // The finale already burst the leftovers: clear them so no hidden cube lingers.
        if (get().match === wonMatch && !get().panel) set({ panel: "won", match: { ...wonMatch, board: emptyBoard() } });
      }, 2100);
    }
    if (result.earned && !result.match.won && !result.match.over) announceEarned(result.earned, result.perfect);
    persistSoon(get);
    if (result.match.over) void submitRanked(get, set);
    return true;
  },

  armPower: (id) => {
    const { profile, match, targeting, visitorBusy } = get();
    if (visitorBusy || get().tutorial) return;
    if (profile.powerups[id] <= 0) {
      set({ panel: "shop", toast: "Buy more in the shop." });
      return;
    }
    if (id === "refresh") {
      const next = voidRanked(refreshTray(match));
      const nextProfile = trackChallenges(
        applyQuestScore({ ...profile, powerups: { ...profile.powerups, refresh: profile.powerups.refresh - 1 } }, next, 1),
        { powers: 1 },
      );
      audio.sfxUi();
      set({ match: next, profile: nextProfile, targeting: null, selected: next.tray.findIndex((p) => p), fx: powerFx("refresh") });
      persistSoon(get);
      return;
    }
    if (id === "freeze") {
      const next = voidRanked(applyFreeze(match));
      const nextProfile = trackChallenges(
        applyQuestScore({ ...profile, powerups: { ...profile.powerups, freeze: profile.powerups.freeze - 1 } }, next, 1),
        { powers: 1 },
      );
      audio.sfxUi();
      set({
        match: next,
        profile: nextProfile,
        targeting: null,
        toast: "Combo shield ready for two drops.",
        fx: powerFx("freeze"),
      });
      persistSoon(get);
      window.setTimeout(() => set({ toast: null }), 1300);
      return;
    }
    set({ targeting: targeting === id ? null : id, selected: null });
  },

  usePowerOnCell: (row, col) => {
    const { targeting, match, profile, visitorBusy } = get();
    if (!targeting || visitorBusy) return false;
    const hit =
      targeting === "hammer"
        ? hammerCell(match, row, col)
        : targeting === "bomb"
          ? bombCell(match, row, col)
          : targeting === "laser"
            ? laserCell(match, row, col)
            : targeting === "cross"
              ? crossCell(match, row, col)
              : targeting === "paint"
                ? paintCell(match, row, col)
                : null;
    const used = hit ? voidRanked(hit) : null;
    if (!used) {
      audio.sfxBad();
      return false;
    }
    if (targeting === "bomb" || targeting === "cross" || targeting === "paint") audio.sfxBomb();
    if (targeting !== "hammer") audio.vibrate([30, 40, 30]);
    else audio.sfxPlace();
    const nextProfile = trackChallenges(
      applyQuestScore({ ...profile, powerups: { ...profile.powerups, [targeting]: profile.powerups[targeting] - 1 } }, used, 1),
      { powers: 1 },
    );
    const cleared = removedCells(match.board, used.board);
    set({
      match: used,
      profile: nextProfile,
      targeting: null,
      panel: used.over ? "over" : get().panel,
      fx: {
        id: fxSeq++,
        landed: [],
        cleared,
        rows: [],
        cols: [],
        origin: { r: row, c: col },
        gained: 0,
        combo: 0,
        praise: null,
        perfect: false,
        shake: profile.settings.shake,
        placedCells: 0,
        special: null,
        milestone: null,
        newBest: false,
        comboWarning: false,
        power: targeting === "hammer" || targeting === "bomb" ? targeting : "bomb",
      },
    });
    persistSoon(get);
    return true;
  },

  cancelTarget: () => set({ targeting: null }),

  newGame: () => {
    const { match } = get();
    const id = match.levelId;
    if (match.over && id) {
      const ended = get().lastResult?.run.endedAt ?? 0;
      logEvent("retry", { mode: match.mode, level: id, within10s: ended > 0 && Date.now() - ended <= 10_000 });
    }
    if (match.mode === "adventure" && id) return get().startAdventure(id);
    if (match.mode === "classic" && id) return get().startClassic(id);
    if (match.mode === "challenge" && match.daily) return get().startDaily();
    if (match.mode === "challenge") {
      const ch = CHALLENGES.find((c) => c.goal.type === match.goal?.type && c.goal.value === match.goal?.value);
      if (ch) return get().startChallenge(ch.id);
    }
    get().startSandbox();
  },

  startSandbox: () => {
    audio.sfxUi();
    beginRun(get, set, newSandboxMatch());
  },

  startRanked: async () => {
    try {
      const { rankedStart } = await import("./ranked-api.ts");
      const res = await rankedStart();
      if (!res.ok) {
        notify({ icon: "⏳", title: res.error === "rate_limited" ? "Too many ranked runs" : "Ranked play is offline", sub: res.error === "rate_limited" ? "Try again in a little while." : "Your game still saves on this device.", tone: "info" });
        return false;
      }
      audio.sfxUi();
      const match = newRankedMatch(res.seed);
      match.ranked = { runId: res.runId, moves: [] };
      beginRun(get, set, match);
      set({ runBanner: { id: Date.now(), title: "Ranked run", sub: "No boosters · your score is checked by the server" } });
      return true;
    } catch {
      notify({ icon: "⏳", title: "Ranked play is offline", sub: "Your game still saves on this device.", tone: "info" });
      return false;
    }
  },

  startAdventure: (levelId) => {
    const level = ADVENTURE.find((l) => l.id === levelId);
    if (!level) return;
    const { profile } = get();
    if (levelId > profile.adventure.unlocked) {
      set({ toast: "Clear the previous island first." });
      window.setTimeout(() => set({ toast: null }), 1400);
      return;
    }
    audio.sfxUi();
    const match = newLevelMatch("adventure", level.id, level.goal, level.stones, adventureFeatures(level.id), level.layout, { tension: tensionFor("adventure", level.id) });
    applyShield(get, set, match);
    // The island that teaches a power block hands out one free, once the board fills, so players see it work.
    const teach: Partial<Record<string, BonusId>> = { stars: "star", arrows: "rocketH", bombs: "bomb", blast: "blast" };
    const gift = level.introduces ? teach[level.introduces] : undefined;
    if (gift) match.bonus = [gift, ...(match.bonus ?? [])].slice(0, 3);
    beginRun(get, set, match);
    // A visitor this island introduces drops in early, and before anyone else.
    const introVisitor = VISITOR_IDS.find((v) => v === level.introduces) ?? null;
    if (introVisitor) set({ visitorFeatured: introVisitor, visitorNextAt: 3 });
    // Introduce the level's new block or visitor the first time it appears.
    const intro = level.introduces;
    if (intro && !get().profile.seenUnlocks.includes(intro)) {
      const p = get().profile;
      set({ panel: "intro", introUnlock: intro, profile: { ...p, seenUnlocks: [...p.seenUnlocks, intro] } });
      persistSoon(get);
    }
  },

  startClassic: (levelId) => {
    const level = CLASSIC.find((l) => l.id === levelId);
    if (!level) return;
    if (levelId > get().profile.classic.unlocked) {
      set({ toast: "Clear the previous level first." });
      window.setTimeout(() => set({ toast: null }), 1400);
      return;
    }
    audio.sfxUi();
    const match = newLevelMatch("classic", level.id, level.goal, 0, PLAIN_FEATURES, undefined, { tension: tensionFor("classic", level.id) });
    applyShield(get, set, match);
    beginRun(get, set, match);
  },

  startDaily: () => {
    audio.sfxUi();
    beginRun(get, set, newDailyMatch(dailyNumber()));
  },

  startChallenge: (id) => {
    const challenge = CHALLENGES.find((c) => c.id === id);
    if (!challenge) return;
    audio.sfxUi();
    beginRun(get, set, newGoalMatch(challenge.goal));
  },

  continueRun: () => {
    const { profile, match } = get();
    if (profile.gems < CONTINUE_COST) {
      set({ panel: "shop", toast: `Need ${CONTINUE_COST} gems to continue.` });
      return;
    }
    const next = voidRanked(continueMatch(match));
    audio.sfxWin();
    const prev = get().runStats;
    set({
      runStats: { ...emptyRun(next.mode, next.levelId), startedAt: prev.startedAt },
      match: next,
      profile: { ...profile, gems: profile.gems - CONTINUE_COST },
      panel: null,
      selected: next.tray.findIndex((p) => p),
    });
    persistSoon(get);
  },

  claimDaily: () => {
    const { profile } = get();
    const now = Date.now();
    if (now < profile.daily.nextAt) return;
    const sameStreak = now - profile.daily.lastClaim < 48 * 3600 * 1000 && profile.daily.lastClaim > 0;
    const streak = sameStreak ? profile.daily.streak + 1 : 1;
    const coins = 50 + streak * 8;
    const gems = 4 + Math.min(6, streak);
    audio.sfxCoin();
    set({
      profile: {
        ...profile,
        coins: profile.coins + coins,
        gems: profile.gems + gems,
        daily: { lastClaim: now, streak, nextAt: now + 8 * 3600 * 1000 },
      },
      toast: `Daily gift: +${coins} Jungle Coins, +${gems} gems`,
    });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1400);
  },

  claimQuest: (id) => {
    const { profile } = get();
    const def = QUESTS.find((q) => q.id === id);
    const progress = profile.quests[id];
    if (!def || !progress || progress.claimed || progress.value < def.target) return;
    audio.sfxCoin();
    set({
      profile: {
        ...profile,
        coins: profile.coins + def.coins,
        gems: profile.gems + def.gems,
        quests: { ...profile.quests, [id]: { ...progress, claimed: true } },
      },
    });
    persistSoon(get);
  },

  buy: (itemId) => {
    const { profile } = get();
    const pack = itemId === "pack";
    const pouch = itemId === "coins";
    if (pack) {
      if (profile.gems < 90) {
        set({ toast: "Not enough gems." });
        return;
      }
      audio.sfxCoin();
      set({
        profile: {
          ...profile,
          gems: profile.gems - 90,
          powerups: {
            hammer: profile.powerups.hammer + 2,
            refresh: profile.powerups.refresh + 2,
            bomb: profile.powerups.bomb + 2,
            freeze: profile.powerups.freeze + 2,
            laser: profile.powerups.laser ?? 0,
            cross: profile.powerups.cross ?? 0,
            paint: profile.powerups.paint ?? 0,
          },
        },
        toast: "Packed four tools.",
      });
      persistSoon(get);
      return;
    }
    if (pouch) {
      if (profile.gems < 40) {
        set({ toast: "Not enough gems." });
        return;
      }
      audio.sfxCoin();
      set({
        profile: { ...profile, gems: profile.gems - 40, coins: profile.coins + 400 },
        toast: "+400 Jungle Coins",
      });
      persistSoon(get);
      return;
    }
    const prices: Record<string, { coins: number; power: PowerId }> = {
      hammer: { coins: 90, power: "hammer" },
      refresh: { coins: 70, power: "refresh" },
      bomb: { coins: 140, power: "bomb" },
      freeze: { coins: 110, power: "freeze" },
      laser: { coins: 160, power: "laser" },
      cross: { coins: 220, power: "cross" },
      paint: { coins: 260, power: "paint" },
    };
    const item = prices[itemId];
    if (!item) return;
    if (profile.coins < item.coins) {
      set({ toast: "Not enough Jungle Coins." });
      return;
    }
    audio.sfxCoin();
    set({
      profile: {
        ...profile,
        coins: profile.coins - item.coins,
        powerups: { ...profile.powerups, [item.power]: profile.powerups[item.power] + 1 },
      },
    });
    persistSoon(get);
  },

  buyItem: (itemId) => {
    const { profile } = get();
    const item = SHOP.find((i) => i.id === itemId);
    if (!item) return;
    if (item.once && profile.live.bought.includes(item.id)) return;
    if (item.coins) {
      if (profile.coins < item.coins) {
        set({ toast: "Not enough Jungle Coins." });
        window.setTimeout(() => set({ toast: null }), 1400);
        return;
      }
      const p = applyGrant({ ...profile, coins: profile.coins - item.coins }, item.grant);
      audio.feelCoins(5);
      set({ profile: p, toast: `Got ${grantText(item.grant)}!` });
    } else if (item.gems) {
      if (profile.gems < item.gems) {
        set({ toast: "Not enough gems." });
        window.setTimeout(() => set({ toast: null }), 1400);
        return;
      }
      const p = applyGrant({ ...profile, gems: profile.gems - item.gems }, item.grant);
      audio.feelCoins(5);
      set({ profile: p, toast: `Got ${grantText(item.grant)}!` });
    } else return;
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1600);
  },

  buyMoney: async (sku) => {
    if (!moneyPrice(sku)) return;
    audio.sfxUi();
    get().persist();
    if (isNative()) {
      // iPhone app: Apple In-App Purchase instead of Stripe.
      try {
        const txn = await nativeBuy(sku);
        get().grantPaid(sku, txn);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "";
        set({ toast: msg === "canceled" ? "Purchase canceled. No charge was made." : msg || "Purchase failed." });
        window.setTimeout(() => set({ toast: null }), 2600);
      }
      return;
    }
    const res = await startCheckout(sku);
    if (!res.ok) {
      set({ toast: res.message });
      window.setTimeout(() => set({ toast: null }), 2600);
    }
  },

  restorePurchases: async () => {
    try {
      const skus = await nativeRestore();
      let p = get().profile;
      for (const sku of skus) {
        const price = moneyPrice(sku);
        const item = SHOP.find((i) => i.id === sku);
        if (!price) continue;
        if (price.grant.skin && !p.live.ownedSkins.includes(price.grant.skin)) p = applyGrant(p, { skin: price.grant.skin });
        else if (item?.once && !p.live.bought.includes(item.id)) p = { ...applyGrant(p, price.grant), live: { ...p.live, bought: [...p.live.bought, item.id] } };
      }
      set({ profile: p, toast: "Purchases restored." });
      get().persist();
    } catch {
      set({ toast: "Couldn't restore purchases. Try again." });
    }
    window.setTimeout(() => set({ toast: null }), 2200);
  },

  grantPaid: (sku, sessionId) => {
    const { profile } = get();
    if (profile.live.paid.includes(sessionId)) return;
    const price = moneyPrice(sku);
    if (!price) return;
    let p = applyGrant(profile, price.grant);
    if (sku === "piggy") {
      const l = normalizeLive(p.live);
      p = { ...p, coins: p.coins + l.piggy, live: { ...l, piggy: 0 } };
      price.grant = { coins: l.piggy };
    }
    const item = SHOP.find((i) => i.id === sku);
    p = {
      ...p,
      live: { ...p.live, paid: [...p.live.paid, sessionId].slice(-50), bought: item?.once ? [...p.live.bought, item.id] : p.live.bought },
    };
    if (price.grant.skin) p = { ...p, skin: price.grant.skin };
    audio.feelCoins(8);
    audio.feelMilestone();
    set({ profile: p, toast: `Thank you! You got ${grantText(price.grant)}.` });
    get().persist();
    window.setTimeout(() => set({ toast: null }), 3000);
  },

  buySkin: (id) => {
    const { profile } = get();
    const skin = SKINS.find((s) => s.id === id);
    if (!skin || profile.live.ownedSkins.includes(id)) return;
    if (profile.coins < skin.coins) {
      set({ toast: `Need ${(skin.coins - profile.coins).toLocaleString("en-US")} more coins.` });
      window.setTimeout(() => set({ toast: null }), 1600);
      return;
    }
    audio.feelCoins(6);
    audio.feelMilestone();
    const p = applyGrant({ ...profile, coins: profile.coins - skin.coins }, { skin: id });
    set({ profile: { ...p, skin: id }, toast: `${skin.name} unlocked!` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1600);
  },

  claimCalendar: () => {
    const { profile } = get();
    const live = normalizeLive(profile.live);
    if (!calendarReady(live)) return;
    const g = DAILY_REWARDS[live.calendar.claimed]!;
    const p = applyGrant({ ...profile, live: { ...live, calendar: { claimed: live.calendar.claimed + 1, last: dayKey() } } }, g);
    audio.feelCoins(6);
    set({ profile: p, toast: `Day ${live.calendar.claimed + 1}: ${grantText(g)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1800);
  },

  claimAlbumPage: (page) => {
    const { profile } = get();
    const live = normalizeLive(profile.live);
    const def = ALBUM[page];
    if (!def || albumHave(live.album, page) < def.stickers.length || live.album.claimed.includes(page)) return;
    const claimed = [...live.album.claimed, page];
    const book = !live.album.book && claimed.length >= ALBUM.length;
    let p = applyGrant({ ...profile, live: { ...live, album: { ...live.album, claimed, book: live.album.book || book } } }, ALBUM_PAGE_PRIZE);
    if (book) p = applyGrant(p, ALBUM_BOOK_PRIZE);
    audio.feelCoins(8);
    audio.feelMilestone();
    set({ profile: p, toast: book ? `Album complete! ${grantText(ALBUM_BOOK_PRIZE)}` : `${def.name} page: ${grantText(ALBUM_PAGE_PRIZE)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 2200);
  },

  claimEventTier: (index) => {
    const { profile } = get();
    const live = normalizeLive(profile.live);
    const tier = EVENT_TIERS[index];
    if (!tier || live.event.pts < tier.pts || live.event.claimed.includes(index)) return;
    const p = applyGrant({ ...profile, live: { ...live, event: { ...live.event, claimed: [...live.event.claimed, index] } } }, tier.grant);
    audio.feelCoins(6);
    audio.feelMilestone();
    set({ profile: p, toast: `Event reward: ${grantText(tier.grant)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1800);
  },

  claimWeekly: (id) => {
    const { profile } = get();
    const live = normalizeLive(profile.live);
    const def = WEEKLY.find((w) => w.id === id);
    if (!def || live.weekly.claimed.includes(id) || (live.weekly.prog[id] ?? 0) < def.target) return;
    const p = applyGrant({ ...profile, live: { ...live, weekly: { ...live.weekly, claimed: [...live.weekly.claimed, id] } } }, def.grant);
    audio.feelCoins(6);
    set({ profile: p, toast: `${def.title}: ${grantText(def.grant)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1800);
  },

  claimQuestChest: () => {
    const { profile } = get();
    const live = normalizeLive(profile.live);
    const allDone = QUESTS.every((q) => profile.quests[q.id].claimed);
    if (!allDone || live.questChest.claimed) return;
    const p = applyGrant({ ...profile, live: { ...live, questChest: { ...live.questChest, claimed: true } } }, QUEST_CHEST);
    audio.feelCoins(8);
    audio.feelMilestone();
    set({ profile: p, toast: `Quest chest: ${grantText(QUEST_CHEST)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1800);
  },

  spinWheel: async (how) => {
    const live = normalizeLive(get().profile.live);
    if (how === "free" && live.spin.free) return null;
    if (how === "earned" && live.earned.spins <= 0) return null;
    if (how === "video") {
      if (live.spin.extra >= SPIN_EXTRA_PER_DAY || get().videoBusy) return null;
      set({ videoBusy: true });
      const ok = await showRewardedVideo("coins");
      set({ videoBusy: false });
      if (!ok) return null;
    }
    const idx = rollSpin();
    const prize = SPIN_PRIZES[idx]!;
    const { profile } = get();
    const l = normalizeLive(profile.live);
    if (how === "earned") {
      set({ profile: applyGrant({ ...profile, live: { ...l, earned: { ...l.earned, spins: l.earned.spins - 1 } } }, prize.grant) });
      persistSoon(get);
      return idx;
    }
    const spin = how === "free" ? { ...l.spin, free: true } : { ...l.spin, extra: l.spin.extra + 1 };
    set({ profile: applyGrant({ ...profile, live: { ...l, spin } }, prize.grant) });
    persistSoon(get);
    return idx;
  },

  claimRace: () => {
    const { profile } = get();
    const l = normalizeLive(profile.live);
    const reward = l.race.reward;
    if (!reward) return;
    const prize = RACE_PRIZES[reward.rank - 1];
    if (!prize) return;
    audio.feelCoins(8);
    audio.feelMilestone();
    set({ profile: applyGrant({ ...profile, live: { ...l, race: { ...l.race, reward: null } } }, prize), toast: `Race prize: ${grantText(prize)}` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 2600);
  },

  breakPiggy: () => {
    const l = normalizeLive(get().profile.live);
    if (l.piggy < PIGGY_MIN) {
      set({ toast: `Fill it to ${PIGGY_MIN.toLocaleString()} Jungle Coins to break it open.` });
      window.setTimeout(() => set({ toast: null }), 2200);
      return;
    }
    void get().buyMoney("piggy");
  },

  watchForCoins: async () => {
    const live = normalizeLive(get().profile.live);
    if (live.ads.n >= AD_DAILY_CAP || get().videoBusy) return;
    set({ videoBusy: true });
    const ok = await showRewardedVideo("coins");
    set({ videoBusy: false });
    if (!ok) return;
    const { profile } = get();
    const l = normalizeLive(profile.live);
    const p = applyGrant({ ...profile, live: { ...l, ads: { ...l.ads, n: l.ads.n + 1 } } }, { coins: AD_COINS });
    audio.feelCoins(6);
    set({ profile: p, toast: `+${AD_COINS} Jungle Coins` });
    persistSoon(get);
    window.setTimeout(() => set({ toast: null }), 1400);
  },

  continueWith: async (how) => {
    const { profile, match } = get();
    if (!match.over) return;
    let p = profile;
    // Video and Pass continues are rescues: an extra row cleared and three
    // trays of small, easy pieces. Gems keep the classic continue.
    let easy = 3;
    let extra = 1;
    if (how === "video") {
      if (get().videoBusy) return; // ad continues are unlimited
      set({ videoBusy: true });
      const ok = await showRewardedVideo("continue");
      set({ videoBusy: false });
      if (!ok) return;
      p = get().profile;
      set({ videoContinueRun: get().runStats.startedAt });
    } else if (how === "pass") {
      if (profile.live.passes <= 0) {
        set({ panel: "shop", toast: "Get a Continue Pass to keep going." });
        window.setTimeout(() => set({ toast: null }), 1800);
        return;
      }
      p = { ...profile, live: { ...profile.live, passes: profile.live.passes - 1 } };
    } else if (how === "coins") {
      const run = get().runStats.startedAt;
      const used = get().coinContinues.run === run ? get().coinContinues.n : 0;
      const cost = coinContinueCost(used);
      if (profile.coins < cost) {
        set({ panel: "coins", toast: `Need ${cost.toLocaleString()} Jungle Coins to continue.` });
        window.setTimeout(() => set({ toast: null }), 1800);
        return;
      }
      p = { ...profile, coins: profile.coins - cost };
      set({ coinContinues: { run, n: used + 1 } });
      audio.feelCoins(4);
    } else {
      if (profile.gems < CONTINUE_COST) {
        set({ panel: "shop", toast: `Need ${CONTINUE_COST} gems to continue.` });
        window.setTimeout(() => set({ toast: null }), 1800);
        return;
      }
      p = { ...profile, gems: profile.gems - CONTINUE_COST };
      easy = 1;
      extra = 0;
    }
    const lr = get().lastResult;
    if (lr?.streak?.lost && lr.run.startedAt === get().runStats.startedAt) {
      p = { ...p, levelStreak: lr.streak.lost };
      set({ lastResult: { ...lr, streak: { ...lr.streak, now: lr.streak.lost, lost: 0 } } });
    }
    logEvent("continue", { how, mode: get().match.mode, level: get().match.levelId });
    const next = voidRanked(continueMatch(get().match, easy, extra));
    audio.sfxWin();
    const prev = get().runStats;
    set({
      runStats: { ...emptyRun(next.mode, next.levelId), startedAt: prev.startedAt },
      match: next,
      profile: p,
      panel: null,
      selected: next.tray.findIndex((x) => x),
      runBanner: { id: Date.now(), title: "You're back!", sub: easy > 1 ? "Easier blocks for the next few turns." : "Two rows cleared." },
    });
    persistSoon(get);
  },

  setSkin: (skin) => {
    if (!get().profile.live.ownedSkins.includes(skin)) return;
    audio.sfxUi();
    set({ profile: { ...get().profile, skin } });
    persistSoon(get);
  },

  claimChallenge: (id) => {
    const { profile } = get();
    const got = claimReward(profile.challenges, id);
    if (!got) return;
    audio.feelCoins(6);
    audio.feelMilestone();
    set({
      profile: {
        ...profile,
        coins: profile.coins + got.reward.coins,
        gems: profile.gems + got.reward.gems,
        challenges: got.state,
      },
    });
    // Save right away: a claimed reward must survive a refresh or a closed tab.
    get().persist();
  },

  settleChallenges: () => {
    const { profile } = get();
    const next = settleProfileChallenges(profile);
    if (next !== profile) {
      set({ profile: next });
      get().persist();
    }
  },
  dismissTip: (key) => {
    const { profile } = get();
    if (profile.seenSpecialTips.includes(key)) return;
    set({ profile: { ...profile, seenSpecialTips: [...profile.seenSpecialTips, key] } });
    persistSoon(get);
  },
  toggleSetting: (key) => {
    const { profile } = get();
    const settings = { ...profile.settings, [key]: !(profile.settings[key] ?? true) };
    audio.setMuted(settings.sfx, settings.music);
    audio.unlockAudio();
    setVoiceEnabled(settings.voice !== false && settings.sfx);
    set({ profile: { ...profile, settings } });
    persistSoon(get);
  },

  resetProgress: () => {
    // Keep a copy so the player can undo the reset.
    const { profile, match: oldMatch } = get();
    try {
      localStorage.setItem(RESET_BACKUP_KEY, JSON.stringify({ ...profile, match: oldMatch }));
    } catch {
      /* storage full or blocked: undo just won't be offered after a reload */
    }
    resetBackup = { ...profile, match: oldMatch };
    const fresh = defaultProfile();
    const match = firstMatch();
    set({ profile: fresh, match, panel: null, selected: 0, tab: "lobby", canUndoReset: true });
    saveProfile({ ...fresh, match });
  },

  undoReset: () => {
    let backup = resetBackup;
    if (!backup) {
      try {
        const raw = localStorage.getItem(RESET_BACKUP_KEY);
        if (raw) backup = JSON.parse(raw);
      } catch {
        backup = null;
      }
    }
    if (!backup) return;
    const restored = ensureMatch(backup as Profile);
    set({ profile: restored, match: sanitizeMatch(restored.match ?? firstMatch()), canUndoReset: false, toast: "Progress restored!" });
    saveProfile(restored);
    resetBackup = null;
    try {
      localStorage.removeItem(RESET_BACKUP_KEY);
    } catch {
      /* ignore */
    }
    window.setTimeout(() => set({ toast: null }), 1800);
  },

  canUndoReset: false,

  dismissLevelUp: () => set({ levelUpTo: null }),

  setToast: (msg) => set({ toast: msg }),

  setPointerBusy: (busy) => set({ pointerBusy: busy }),

  visitorSkip: 0,
  skipVisitor: () => {
    if (get().visitorEvent) set({ visitorSkip: get().visitorSkip + 1 });
  },

  maybeVisitor: () => {
    const s = get();
    if (!s.started || s.tab !== "home" || s.panel || s.visitorBusy || s.visitorEvent || s.pointerBusy || s.targeting) return;
    if (s.match.over || s.match.won) return;
    if (s.match.features.visitors.length === 0) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (s.match.moves < Math.max(s.visitorFeatured ? 3 : 6, s.visitorNextAt)) return;
    startVisit(get, set, null);
  },

  summonVisitor: (id) => startVisit(get, set, id),

  commitVisitor: () => {
    const { visitorEvent, visitorApplied, match } = get();
    if (!visitorEvent || visitorApplied) return;
    const result = applyVisitorAction(match, visitorEvent.action);
    if (!result) {
      set({ visitorApplied: true });
      return;
    }
    const clear = result.clear;
    set({
      match: result.match,
      visitorApplied: true,
      profile: trackChallenges(get().profile, { visitors: 1, specials: clear?.fired.length ?? 0 }),
      fx: clear
        ? {
            id: fxSeq++,
            landed: [],
            cleared: clear.cells,
            rows: clear.rows,
            cols: clear.cols,
            origin: centerOf(clear.cells, { r: 3, c: 3 }),
            gained: 0,
            combo: 0,
            praise: praiseFor(clear.lines, false),
            perfect: false,
            shake: false,
            placedCells: 0,
            special: null,
            milestone: null,
            newBest: false,
            comboWarning: false,
            fired: clear.fired,
            swept: clear.swept ?? null,
          }
        : visitorEvent.action.kind === "move"
          ? { ...(get().fx ?? ({} as NonNullable<GameStore["fx"]>)), id: fxSeq++, landed: [{ r: visitorEvent.action.to[0], c: visitorEvent.action.to[1] }], cleared: [], rows: [], cols: [], gained: 0, combo: 0, praise: null, perfect: false, shake: false, placedCells: 1, special: null, milestone: null, newBest: false, comboWarning: false, fired: [], swept: null, origin: { r: visitorEvent.action.to[0], c: visitorEvent.action.to[1] } }
          : get().fx,
    });
    persistSoon(get);
  },

  setVisitorHide: (cells) => set({ visitorHide: cells }),

  endVisitor: () => {
    const { match } = get();
    set({
      visitorBusy: false,
      visitorEvent: null,
      visitorApplied: false,
      visitorHide: [],
      visitorNextAt: nextVisitAt(match.moves, Math.random),
    });
  },
}));

/**
 * A run just ended: score it (Puzzle IQ), fold it into the player's card,
 * work out percentile and awards, and post the card to the leaderboard.
 */
let remindersBound = false;
/** When this play session started, and whether the break nudge has shown. */
const sessionStart = Date.now();
let breakShown = false;
/** A friendly "take a break" after 45+ minutes of play in one sitting (once per session). */
function breakNudge(): void {
  if (breakShown || Date.now() - sessionStart < 45 * 60_000) return;
  breakShown = true;
  window.setTimeout(() => notify({ icon: "🌴", title: "You've played 45 minutes", sub: "Great time for a quick stretch. Your progress is saved.", tone: "info" }), 2600);
}
/** Set by a 3+ day comeback: the next campaign level deals more gently. */
let comebackEasy = false;
/** Campaign tension, halved once after a comeback. */
function tensionFor(mode: "adventure" | "classic", id: number): number {
  const t = levelTension(mode, id);
  if (!comebackEasy) return t;
  comebackEasy = false;
  return t * 0.5;
}
let remindersAsked = false;

/** Friendly nudges for when the player is away (only what's actually waiting for them). */
function buildReminders(p: Profile): Reminder[] {
  const out: Reminder[] = [];
  const now = Date.now();
  const l = normalizeLive(p.live);
  if (p.daily.nextAt > now) out.push({ id: 101, title: "🎁 Your daily gift is ready!", body: "Free Jungle Coins are waiting on the island.", at: new Date(p.daily.nextAt) });
  if (l.earned.spins > 0) out.push({ id: 102, title: "🎡 You have a bonus spin!", body: "Spin the Lucky Wheel. The jackpot is 100 gems.", at: new Date(now + 3 * 3600_000) });
  if (p.levelStreak >= 2 && p.settings.streakNudges !== false) out.push({ id: 103, title: `🔥 Keep your ${p.levelStreak}-win streak alive!`, body: "Win an island today and push for the next streak reward.", at: new Date(now + 20 * 3600_000) });
  out.push({ id: 104, title: "🏁 This week's Island Race is on", body: "Every island you win counts toward the race prizes.", at: new Date(now + 26 * 3600_000) });
  if (l.piggy >= PIGGY_MIN) out.push({ id: 105, title: "🐷 Your piggy bank is ready to break", body: `${l.piggy.toLocaleString("en-US")} Jungle Coins saved up inside.`, at: new Date(now + 48 * 3600_000) });
  out.push({ id: 106, title: "🌴 A new island is waiting", body: "Come back for a welcome gift and a fresh island.", at: new Date(now + 72 * 3600_000) });
  // At most one nudge a day: keep the earliest, skip any that land within 22 hours of the last one kept.
  out.sort((a, b) => a.at.getTime() - b.at.getTime());
  const kept: Reminder[] = [];
  for (const r of out) if (!kept.length || r.at.getTime() - kept[kept.length - 1]!.at.getTime() >= 22 * 3600_000) kept.push(r);
  return kept;
}

function finishRun(rs: RunStats, match: Match, profile: Profile): { profile: Profile; result: RunResult } {
  const run: RunStats = { ...rs, endedAt: Date.now(), won: match.won, spacesLeft: match.board.flat().filter((c) => c.t === "e").length };
  const iq = puzzleIq(run);
  const levelMode = match.mode === "classic" || match.mode === "adventure";
  let levelStreak = profile.levelStreak;
  let streak: StreakOutcome | undefined;
  let rewarded = profile;
  if (levelMode) {
    const lost = !match.won && !match.shielded ? profile.levelStreak : 0;
    levelStreak = match.won ? profile.levelStreak + 1 : match.shielded ? profile.levelStreak : 0;
    const m = match.won ? STREAK_MILESTONES[levelStreak] : undefined;
    if (m) {
      rewarded = {
        ...profile,
        coins: profile.coins + m.coins,
        gems: profile.gems + m.gems,
        streakShields: profile.streakShields + m.shields,
        powerups: m.power ? { ...profile.powerups, [m.power]: profile.powerups[m.power] + 1 } : profile.powerups,
      };
    }
    streak = { now: levelStreak, best: Math.max(profile.bestStreak, levelStreak), lost, shielded: !match.won && match.shielded, milestone: m?.label };
  }
  const before = profile.card;
  const card = addRun(before, run, iq, levelStreak);
  gcSubmit({ score: card.best.score, iq: card.best.iq });
  const board = useBoard.getState();
  const cards = { ...board.cards, [board.myId]: card };
  // Compare against real results only: other players' recent IQs, or the
  // player's own earlier games when there aren't enough of those.
  const others = Object.entries(cards)
    .filter(([id]) => id !== board.myId)
    .flatMap(([, c]) => c.iqs ?? []);
  let pct = percentileOf(iq, others);
  let versus: RunResult["versus"] = "players";
  if (pct === null) {
    pct = percentileOf(iq, before.iqs ?? []);
    versus = "your games";
  }
  const awards = awardsFor(board.myId, cards, Object.keys(cards).length > 1 ? null : before);
  void postCard(card);
  return {
    profile: { ...rewarded, card, levelStreak, bestStreak: Math.max(profile.bestStreak, levelStreak) },
    result: { iq, pct, versus, awards, run, streak },
  };
}

/** An effects event for a power-up that doesn't touch board cells. */
function powerFx(power: "refresh" | "freeze"): BoardFx {
  return {
    id: fxSeq++,
    landed: [],
    cleared: [],
    rows: [],
    cols: [],
    origin: { r: 3.5, c: 3.5 },
    gained: 0,
    combo: 0,
    praise: null,
    perfect: false,
    shake: false,
    placedCells: 0,
    special: null,
    milestone: null,
    newBest: false,
    comboWarning: false,
    power,
  };
}

/** One move in the tutorial: it must go on the glowing spot. */
function tutorialPlace(get: () => GameStore, set: (partial: Partial<GameStore>) => void, trayIndex: number, row: number, col: number): boolean {
  const { tutorial, match, profile } = get();
  if (!tutorial || tutorial.phase !== "play") return false;
  const step = LESSONS[tutorial.lesson][tutorial.index]!;
  // Be forgiving: anywhere close to the glowing spot counts.
  if (Math.abs(row - step.at.r) > 2 || Math.abs(col - step.at.c) > 2) {
    audio.feelNope();
    set({ toast: "Try the glowing squares!" });
    window.setTimeout(() => get().toast === "Try the glowing squares!" && set({ toast: null }), 1400);
    return false;
  }
  row = step.at.r;
  col = step.at.c;
  const placedPiece = match.tray[trayIndex];
  const result = placePiece(match, trayIndex, row, col);
  if (!result.ok) {
    audio.feelNope();
    return false;
  }
  // Only this step's piece: no refills, no game over.
  const next = { ...result.match, tray: [null, null, null], over: false, won: false };
  const clear = result.clear;
  const landed = placedPiece ? placedPiece.cells.map(([dr, dc]) => ({ r: row + dr, c: col + dc })) : [];
  const fx: BoardFx = {
    id: fxSeq++,
    landed,
    cleared: clear?.cells ?? [],
    rows: clear?.rows ?? [],
    cols: clear?.cols ?? [],
    origin: centerOf(landed, { r: row, c: col }),
    gained: result.gained,
    combo: 0,
    praise: null,
    perfect: false,
    shake: Boolean(clear && profile.settings.shake && (clear.bombs || clear.blasts)),
    placedCells: placedPiece?.cells.length ?? 1,
    special: clear?.blasts ? "blast" : clear?.bombs ? "bomb" : clear?.rockets ? "rocket" : null,
    milestone: null,
    newBest: false,
    comboWarning: false,
    fired: clear?.fired ?? [],
    caption: null,
  };
  set({ match: next, fx, selected: null, tutorial: { ...tutorial, phase: "praise" } });
  cheer(step.praise, { delayMs: 350 });
  const lessonAt = tutorial.lesson;
  const indexAt = tutorial.index;
  window.setTimeout(() => {
    const t = get().tutorial;
    if (!t || t.lesson !== lessonAt || t.index !== indexAt) return;
    const steps = LESSONS[t.lesson];
    if (t.index + 1 < steps.length) {
      set({ tutorial: { ...t, index: t.index + 1, phase: "play" }, match: stepMatch(steps[t.index + 1]!) });
    } else {
      // Celebrate on a "Tutorial complete" screen; its button returns to the game.
      audio.feelLevelComplete();
      cheer(t.lesson === "basics" ? "Tutorial complete! You're ready!" : "You got it!", { delayMs: 300, priority: true });
      set({ tutorial: { ...t, phase: "done" } });
    }
  }, clear?.blasts || clear?.bombs || clear?.rockets ? 2100 : 1600);
  return true;
}

function endTutorial(get: () => GameStore, set: (partial: Partial<GameStore>) => void, lesson: LessonId, profile: Profile): void {
  const t = get().tutorial;
  if (!t) return;
  const tips = lesson === "arrows" ? ["rocketH", "rocketV"] : lesson === "bombs" ? ["bomb"] : lesson === "blast" ? ["blast"] : [];
  const nextProfile: Profile = {
    ...profile,
    tutorialDone: true,
    seenHowTo: true,
    seenShapesIntro: true,
    seenSpecialTips: [...new Set([...profile.seenSpecialTips, ...tips, `lesson:${lesson}`])],
  };
  set({
    tutorial: null,
    match: t.saved,
    profile: nextProfile,
    selected: null,
    toast: lesson === "basics" ? "You’re ready! Have fun." : "Now you know! Back to your game.",
  });
  window.setTimeout(() => set({ toast: null }), 1400);
  persistSoon(get);
}

/** Fresh milestone flags; `resume` keeps flags already earned in a saved run. */
function runFlagsFor(match: Match, profile: Profile, resume: boolean): RunFlags {
  const pct = match.goal ? match.goalProgress / match.goal.value : 0;
  const best = match.mode === "sandbox" ? profile.sandboxBest : profile.highScore;
  return {
    half: resume && pct >= 0.5,
    almost: resume && pct >= 0.85,
    newBest: resume && match.score >= best && best > 0,
    bestAtStart: best,
  };
}

const EARNED_INFO: Record<BonusId, { icon: string; name: string }> = {
  rocketH: { icon: "➡️", name: "Arrow block" },
  rocketV: { icon: "⬆️", name: "Arrow block" },
  bomb: { icon: "💣", name: "Bomb block" },
  blast: { icon: "🌟", name: "Golden block" },
  star: { icon: "⭐", name: "Star color bomb" },
};

/** "You made a Bomb block!" — earned power blocks are the reward for big plays. */
function announceEarned(earned: BonusId[], perfect: boolean): void {
  const top = earned.includes("star") ? "star" : earned[0]!;
  const info = EARNED_INFO[top];
  const how = top === "star" ? (perfect ? "Perfect clear!" : "Combo ×10!") : top === "blast" ? "4 lines at once!" : top === "bomb" ? "3 lines at once!" : "2 lines at once!";
  window.setTimeout(() => {
    audio.feelMilestone();
    notify({ icon: info.icon, title: `${how} You made ${/^[AEIOU]/.test(info.name) ? "an" : "a"} ${info.name}`, sub: "It comes in your tray. Use it!", tone: "win" });
    if (top === "star") cheer(`You earned a star!`, { priority: true });
  }, 450);
}

/** Spend the armed Streak Shield on this level (only when there is a streak worth protecting). */
function applyShield(get: () => GameStore, set: (partial: Partial<GameStore>) => void, match: Match): void {
  const { profile, shieldArmed } = get();
  if (!shieldArmed) return;
  set({ shieldArmed: false });
  if (profile.streakShields <= 0 || profile.levelStreak < 2) return;
  match.shielded = true;
  set({ profile: { ...profile, streakShields: profile.streakShields - 1 } });
}

/** Shared reset for starting any run. */
function beginRun(get: () => GameStore, set: (partial: Partial<GameStore>) => void, match: Match): void {
  const { profile } = get();
  set({
    match,
    tab: "home",
    panel: null,
    selected: 0,
    targeting: null,
    fx: null,
    visitorBusy: false,
    visitorEvent: null,
    visitorApplied: false,
    visitorHide: [],
    visitorLast: null,
    visitorNextAt: 8,
    visitorSeen: {},
    visitorFeatured: null,
    run: runFlagsFor(match, profile, false),
    runStats: emptyRun(match.mode, match.levelId),
    profile: { ...profile, games: profile.games + 1, seenHowTo: true },
    runBanner: bannerFor(match),
  });
  persistSoon(get);
}

/** A booster or continue in a ranked run: it keeps playing but no longer counts. */
function voidRanked(next: Match): Match {
  if (!next.ranked || next.ranked.void) return next;
  notify({ icon: "ℹ️", title: "This run is no longer ranked", sub: "Boosters and continues aren't allowed in ranked play.", tone: "info" });
  return { ...next, ranked: { ...next.ranked, void: "booster" } };
}

let submitting = false;
/** Send a finished ranked run for verification and report the server's answer. */
async function submitRanked(get: () => GameStore, set: (partial: Partial<GameStore>) => void): Promise<void> {
  const m = get().match;
  if (!m.ranked || m.ranked.void || m.ranked.submitted || submitting) return;
  submitting = true;
  try {
    const { rankedSubmit } = await import("./ranked-api.ts");
    const res = await rankedSubmit({ data: { runId: m.ranked.runId, moves: m.ranked.moves, rules: m.dealRules ?? CURRENT_DEAL_RULES } });
    const cur = get().match;
    if (cur.ranked?.runId === m.ranked.runId) set({ match: { ...cur, ranked: { ...cur.ranked, submitted: true } } });
    persistSoon(get);
    if (res.ok) {
      notify({ icon: "🏆", title: `Verified: ${res.score.toLocaleString("en-US")}`, sub: `#${res.rank} on the ranked board${res.best ? " · new personal best!" : ""}`, tone: "win" });
    } else if (res.error !== "unavailable") {
      notify({ icon: "⚠️", title: "Score not verified", sub: res.error === "expired" ? "Ranked runs must finish within 3 hours." : "This run couldn't be checked.", tone: "info" });
    }
  } catch {
    // Offline: the run stays unsent and goes out on the next load.
  } finally {
    submitting = false;
  }
}

let bannerSeq = 1;
function bannerFor(match: Match): GameStore["runBanner"] {
  const sub = match.goal ? goalLabel(match.goal) : "Chase your best score";
  if (match.mode === "adventure" && match.levelId) {
    const lvl = ADVENTURE.find((l) => l.id === match.levelId);
    return { id: bannerSeq++, title: `Island ${match.levelId}${lvl ? ` · ${lvl.name}` : ""}`, sub };
  }
  if (match.mode === "classic" && match.levelId) return { id: bannerSeq++, title: `Classic · Level ${match.levelId}`, sub };
  if (match.mode === "sandbox") return { id: bannerSeq++, title: "Sandbox", sub };
  return { id: bannerSeq++, title: "Challenge", sub };
}

function startVisit(
  get: () => GameStore,
  set: (partial: Partial<GameStore>) => void,
  forced: VisitorId | null,
): boolean {
  const s = get();
  if (s.visitorBusy || s.visitorEvent) return false;
  if (s.match.over || s.match.won) return false;
  if (!forced && (s.tab !== "home" || s.panel)) return false;
  // Surprise visits (a character moving, breaking or swapping blocks mid-turn) read as
  // blocks glitching around, so visitors only appear for their own introduction now.
  if (!forced) return false;
  const mood = pickMood(s.profile.level, s.match.moves, Math.random);
  const allowed = VISITOR_IDS.filter((id) => s.match.features.visitors.includes(id));
  const pool = allowed.length > 1 ? allowed.filter((id) => id !== s.visitorLast) : allowed;
  const featured = !forced && s.visitorFeatured && allowed.includes(s.visitorFeatured) ? s.visitorFeatured : null;
  const order = forced ? [forced] : featured ? [featured, ...shuffleIds(pool.filter((v) => v !== featured))] : shuffleIds(pool);
  for (const visitor of order) {
    const action = planVisitor(s.match, visitor, mood);
    if (!action) continue;
    const seen = s.visitorSeen[visitor] ?? 0;
    const event: VisitorEvent = {
      id: visitSeq++,
      visitor,
      action,
      mood,
      showName: seen < 2,
    };
    set({
      visitorBusy: true,
      visitorEvent: event,
      visitorApplied: false,
      visitorLast: visitor,
      visitorSeen: { ...s.visitorSeen, [visitor]: seen + 1 },
      visitorFeatured: visitor === s.visitorFeatured ? null : s.visitorFeatured,
      targeting: null,
      tab: "home",
      panel: forced ? null : s.panel,
    });
    // Never let a visit that fails to finish (animation hiccup) lock the board.
    const evId = event.id;
    window.setTimeout(() => {
      const now = useGame.getState();
      if (now.visitorBusy && now.visitorEvent?.id === evId) useGame.setState({ visitorBusy: false, visitorEvent: null, visitorHide: [] });
    }, 9000);
    return true;
  }
  set({ visitorNextAt: s.match.moves + 3, toast: forced ? "No safe visit right now." : s.toast });
  if (forced) window.setTimeout(() => set({ toast: null }), 1400);
  return false;
}

function shuffleIds(ids: VisitorId[]): VisitorId[] {
  const next = ids.slice();
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
  }
  return next;
}

if (typeof window !== "undefined" && import.meta.env.DEV) (window as unknown as { __game: typeof useGame }).__game = useGame;

/*
 * Safety net: once a round's result screen (win or out-of-moves) has been shown,
 * closing anything opened from it (bonus spin, race, shop, an ad) brings the
 * result screen back, so the player is never stranded on a finished board.
 */
if (typeof window !== "undefined") {
  let resultRun = -1;
  useGame.subscribe((s, prev) => {
    if (s.panel === "won" || s.panel === "over") resultRun = s.runStats.startedAt;
    if (s.panel !== null || prev.panel === null) return;
    if (s.tab !== "home" || resultRun !== s.runStats.startedAt) return;
    const want = s.match.won ? "won" : s.match.over ? "over" : null;
    if (want) window.setTimeout(() => {
      const now = useGame.getState();
      if (now.panel === null && now.runStats.startedAt === resultRun && (now.match.won || now.match.over)) useGame.setState({ panel: want });
    }, 250);
  });
}
