import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AD_MODE, hasNativeAds, resetNativeAds, showNativeRewarded, warmNativeAds } from "./native-ads.ts";

type Opts = {
  /** The real iPhone bridge returns a plain handle, not a promise. */
  promiseHandles?: boolean;
  consent?: () => Promise<unknown>;
  prepare?: () => Promise<unknown>;
  show?: (fire: (e: string) => void) => Promise<unknown>;
};

function phone(o: Opts = {}) {
  const log: string[] = [];
  const listeners = new Map<string, Set<() => void>>();
  const fire = (e: string) => listeners.get(e)?.forEach((f) => f());
  const requests: Array<Record<string, unknown>> = [];
  const AdMob = {
    requestConsentInfo: o.consent ?? (async () => ({ status: "NOT_REQUIRED", canRequestAds: true })),
    initialize: async (x: { initializeForTesting: boolean }) => void log.push(`init test=${x.initializeForTesting}`),
    prepareRewardVideoAd: async (x: Record<string, unknown>) => {
      log.push("load");
      requests.push(x);
      return o.prepare?.();
    },
    addListener: (e: string, cb: () => void) => {
      if (!listeners.has(e)) listeners.set(e, new Set());
      listeners.get(e)!.add(cb);
      const h = { remove: async () => void listeners.get(e)!.delete(cb) };
      return o.promiseHandles ? Promise.resolve(h) : h;
    },
    showRewardVideoAd: () => {
      log.push("show");
      return (o.show ?? watched)(fire);
    },
  };
  (globalThis as Record<string, unknown>).window = { Capacitor: { isNativePlatform: () => true, Plugins: { AdMob } } };
  return { log, requests, open: () => [...listeners.values()].reduce((n, s) => n + s.size, 0) };
}

const watched = (fire: (e: string) => void) =>
  new Promise((resolve) => {
    setTimeout(() => (fire("onRewardedVideoAdReward"), resolve({ amount: 1 })), 5);
    setTimeout(() => fire("onRewardedVideoAdDismissed"), 30);
  });

afterEach(() => {
  resetNativeAds();
  delete (globalThis as Record<string, unknown>).window;
});

test("does nothing on the website", async () => {
  (globalThis as Record<string, unknown>).window = {};
  assert.equal(hasNativeAds(), false);
  assert.equal(await showNativeRewarded(), "unavailable");
});

test("builds use Google's test ads unless told otherwise", async () => {
  const p = phone();
  await showNativeRewarded();
  assert.equal(AD_MODE, "bj-ads-mode:test");
  assert.equal(p.log[0], "init test=true");
  assert.equal(p.requests[0]!.isTesting, true);
  assert.equal(p.requests[0]!.npa, true);
});

for (const promiseHandles of [false, true]) {
  test(`a watched video pays out once the player is back (promise handles: ${promiseHandles})`, async () => {
    const p = phone({ promiseHandles });
    const t0 = Date.now();
    assert.equal(await showNativeRewarded(), "earned");
    assert.ok(Date.now() - t0 >= 25, "waits for the video to close, not just for the reward");
    assert.equal(p.open(), 0, "listeners are cleaned up");
  });
}

test("closing early pays nothing", async () => {
  phone({
    show: async (fire) => {
      setTimeout(() => fire("onRewardedVideoAdDismissed"), 2);
      throw Object.assign(new Error("Rewarded ad dismissed before earning a reward."), { code: "REWARDED_AD_CANCELLED" });
    },
  });
  assert.equal(await showNativeRewarded(), "closed");
});

test("no video, slow video and failed video all fall back", async () => {
  phone({ prepare: async () => Promise.reject(new Error("no fill")) });
  assert.equal(await showNativeRewarded(), "unavailable");
  resetNativeAds();
  const slow = phone({ prepare: () => new Promise((r) => setTimeout(r, 200)) });
  assert.equal(await showNativeRewarded(20), "unavailable");
  assert.ok(!slow.log.includes("show"), "a late video never opens over the game");
  resetNativeAds();
  phone({ show: async () => Promise.reject(new Error("already presenting")) });
  assert.equal(await showNativeRewarded(), "unavailable");
});

test("a video is loaded ahead, used once, then replaced", async () => {
  const p = phone();
  warmNativeAds();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(p.log, ["init test=true", "load"]);
  await showNativeRewarded();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(p.log, ["init test=true", "load", "show", "load"]);
});

test("consent refused means no ad request", async () => {
  const p = phone({ consent: async () => ({ status: "REQUIRED", isConsentFormAvailable: false, canRequestAds: false }) });
  assert.equal(await showNativeRewarded(), "unavailable");
  assert.deepEqual(p.log, []);
});

test("if the consent check fails, ads run outside Europe only", async () => {
  const real = Intl.DateTimeFormat;
  const at = (timeZone: string) => ((Intl as unknown as Record<string, unknown>).DateTimeFormat = () => ({ resolvedOptions: () => ({ timeZone }) }));
  const consent = async () => Promise.reject(new Error("no form configured"));
  try {
    at("Europe/Paris");
    const eu = phone({ consent });
    assert.equal(await showNativeRewarded(), "unavailable");
    assert.deepEqual(eu.log, []);
    resetNativeAds();
    at("America/New_York");
    phone({ consent });
    assert.equal(await showNativeRewarded(), "earned");
  } finally {
    (Intl as unknown as Record<string, unknown>).DateTimeFormat = real;
  }
});
