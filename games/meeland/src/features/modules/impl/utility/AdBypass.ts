// InitSdk#requestRewardedAd
import playcanvasRefs, { playcanvasReady } from "@/utils/refs/playcanvas";
import { Category, createProxy } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

let proto,
	origRequestRewardedAd: (notification: string, event: string, argument: string) => void,
	origRequestMidroll: (done: (success: boolean, skip?: string) => void) => void;
const origAdCbs = new Map<string, EventHandle[]>();
// These give no benefits.
// For rewarded ads, we still want the reward... but not the ad.
// The midroll callback needs to call the callback, otherwise nothing happens.
const AD_CALLBACKS = ["SDK:RequestBannerAd"]; // SON just hardcode ts

export default class AdBypass extends Mod {
	public name = "AdBypass";
	public category = Category.UTILITY;
	#patch() {
		const { application: app } = playcanvasRefs;
		function hookCallback<T extends Function>(
			name: string, origFn: T, patched: T
		) {
			const cbs: EventHandle[] = app._callbacks.get(name);
			if (!cbs) return;
			const cb = cbs.find(x => x.callback === origFn);
			if (!cb) return;
			cb.callback = patched;
		}
		// SDK:RequestMidroll
		const requestMidroll = createProxy(origRequestMidroll, {
			apply: (t, ta, aa: [done: (success: boolean, skip?: string) => void]) => {
				if (this.enabled) {
					aa[0](true);
					return;
				}
				return Reflect.apply(t, ta, aa);
			},
		}, ["call"]);
		hookCallback("SDK:RequestMidroll", origRequestMidroll, requestMidroll);
		proto.requestMidroll = requestMidroll;
		// SDK:RequestRewardedAd
		const requestRewardedAd = createProxy(origRequestRewardedAd, {
			apply: (target, thisArg, argArray: [notification: string, event: string, argument: string]) => {
				if (this.enabled) {
					const [, event, argument] = argArray;
					thisArg.app.fire(event, argument);
					return;
				}
				return Reflect.apply(target, thisArg, argArray);
			}
		}, ["call"]);
		hookCallback("SDK:RequestRewardedAd", origRequestRewardedAd, requestRewardedAd);
		proto.requestRewardedAd = requestRewardedAd;
	}
	protected onDisable(): void {
		if (!proto) return;
		playcanvasReady.then(app => {
			for (const name of AD_CALLBACKS) {
				const cbs: EventHandle[] = origAdCbs.get(name);
				if (!cbs) continue;
				app._callbacks.set(name, cbs);
			}
			if (origRequestMidroll)
				proto.requestMidroll = origRequestMidroll;
			if (origRequestRewardedAd)
				proto.requestRewardedAd = origRequestRewardedAd;
		});
	}
	protected onEnable(): void {
		playcanvasReady.then(app => {
			//SDK:RequestMidroll
			for (const name of AD_CALLBACKS) {
				const cbs: EventHandle[] = app._callbacks.get(name);
				if (!cbs) continue;
				origAdCbs.set(name, cbs);
				app._callbacks.set(name, []);
			}
			const { initSdk } = app.scripts._scripts;
			proto = initSdk.prototype;
			origRequestRewardedAd = proto.requestRewardedAd;
			origRequestMidroll = proto.requestMidroll;
			this.#patch();
		});
	}
}
