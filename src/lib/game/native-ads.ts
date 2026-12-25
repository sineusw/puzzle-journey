/**
 * Google AdMob rewarded videos in the iPhone app. Does nothing on the website.
 *
 * Videos only ever open from a button the player taps (continue, free coins,
 * extra spin). They are non-personalized and the app doesn't track, so there is
 * no tracking prompt. Builds use Google's test ads unless VITE_ADMOB_MODE is
 * "production", so nobody testing the app loads or taps a real ad.
 */

const REWARDED_UNIT = "ca-app-pub-3321938987480073/6188822484";
const LIVE = import.meta.env?.VITE_ADMOB_MODE === "production";
/** Kept as a readable string so the release check can confirm it in the finished app. */
export const AD_MODE = LIVE ? "bj-ads-mode:production" : "bj-ads-mode:test";

/** How long a player waits for a video before the house video steps in. */
export const LOAD_TIMEOUT_MS = 8_000;
/** Google drops a loaded video after an hour. */
const FRESH_MS = 55 * 60_000;

export type AdResult = "earned" | "closed" | "unavailable";

type Handle = { remove?: () => unknown };
type AdMob = {
  initialize: (o: { initializeForTesting: boolean }) => Promise<unknown>;
  requestConsentInfo?: () => Promise<{ status?: string; isConsentFormAvailable?: boolean; canRequestAds?: boolean }>;
  showConsentForm?: () => Promise<{ canRequestAds?: boolean }>;
  prepareRewardVideoAd: (o: { adId: string; isTesting: boolean; npa: boolean }) => Promise<unknown>;
  showRewardVideoAd: () => Promise<unknown>;
  /** The native bridge returns the handle directly; @capacitor/core returns a promise of it. */
  addListener: (event: string, cb: () => void) => Handle | Promise<Handle>;
};

function admob(): AdMob | null {
  if (typeof window === "undefined") return null;
  const c = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { AdMob?: AdMob } } }).Capacitor;
  return (c?.isNativePlatform?.() && c.Plugins?.AdMob) || null;
}

export function hasNativeAds(): boolean {
  return admob() !== null;
}

/** Used only when Google's consent check can't answer: be careful where consent is required by law. */
function maybeEurope(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return !tz || /^(Europe|Arctic)\/|^Atlantic\/(Reykjavik|Azores|Madeira|Canary|Faroe)|^Asia\/(Nicosia|Famagusta)|^Africa\/Ceuta/.test(tz);
  } catch {
    return true;
  }
}

let ready: Promise<boolean> | null = null;
let loading: Promise<boolean> | null = null;
let loadedAt = 0;

/** Consent first, then start the ad SDK. False means no ads on this phone. */
function start(A: AdMob): Promise<boolean> {
  ready ??= (async () => {
    let allowed: boolean;
    try {
      let info = await A.requestConsentInfo?.();
      if (info?.status === "REQUIRED" && info.isConsentFormAvailable && A.showConsentForm) {
        info = { ...info, ...(await A.showConsentForm()) };
      }
      allowed = info?.canRequestAds === true;
    } catch {
      allowed = !maybeEurope();
    }
    if (!allowed) return false;
    await A.initialize({ initializeForTesting: !LIVE });
    return true;
  })().catch(() => {
    ready = null; // offline at launch: try again next time
    return false;
  });
  return ready;
}

function load(A: AdMob): Promise<boolean> {
  if (loadedAt && Date.now() - loadedAt < FRESH_MS) return Promise.resolve(true);
  loading ??= (async () => {
    try {
      if (!(await start(A))) return false;
      await A.prepareRewardVideoAd({ adId: REWARDED_UNIT, isTesting: !LIVE, npa: true });
      loadedAt = Date.now();
      return true;
    } catch {
      return false;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** Get a video ready ahead of time so it opens at once. */
export function warmNativeAds(): void {
  const A = admob();
  if (A) void load(A);
}

/** Plays one rewarded video and settles after the player is back in the game. */
export async function showNativeRewarded(timeoutMs = LOAD_TIMEOUT_MS): Promise<AdResult> {
  const A = admob();
  if (!A) return "unavailable";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const loaded = await Promise.race([
    load(A),
    new Promise<boolean>((r) => {
      timer = setTimeout(() => r(false), timeoutMs);
    }),
  ]);
  clearTimeout(timer);
  if (!loaded) return "unavailable";

  const handles: Handle[] = [];
  let earned = false;
  let result: AdResult;
  try {
    result = await new Promise<AdResult>((resolve, reject) => {
      void (async () => {
        const on = async (event: string, cb: () => void) => void handles.push(await A.addListener(event, cb));
        await on("onRewardedVideoAdReward", () => void (earned = true));
        await on("onRewardedVideoAdDismissed", () => resolve(earned ? "earned" : "closed"));
        await on("onRewardedVideoAdFailedToShow", () => resolve("unavailable"));
        loadedAt = 0; // a video plays once
        A.showRewardVideoAd().then(
          () => void (earned = true), // earned, but the video may still be on screen: wait for the close
          (e: unknown) => {
            const x = e as { code?: unknown; message?: unknown } | null;
            resolve(/cancel|dismiss/i.test(`${x?.code ?? ""} ${x?.message ?? ""}`) ? "closed" : "unavailable");
          },
        );
      })().catch(reject);
    });
  } catch {
    result = "unavailable";
  }
  for (const h of handles) {
    try {
      void h.remove?.();
    } catch {
      /* already gone */
    }
  }
  void load(A);
  return result;
}

/** Tests only. */
export function resetNativeAds(): void {
  ready = null;
  loading = null;
  loadedAt = 0;
}
