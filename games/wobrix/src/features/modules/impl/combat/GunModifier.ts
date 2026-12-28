import { Category, createProxy, Mod } from "@vape-rewrite/core";

import { ready } from "@/hooks/gameHook";
import { findRecoilFunction, findSpreadFunction } from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

export default class GunModifier extends Mod {
	name = "GunModifier";
	category = Category.COMBAT;

	readonly #spreadSetting = this.createToggleSetting("Modify Spread", true);
	readonly #spreadMultiplierSetting = this.createSliderSetting("Spread %", 0, 0, 100);
	readonly #recoilSetting = this.createToggleSetting("Modify Recoil", true);
	readonly #recoilYawSetting = this.createSliderSetting("Recoil Yaw%", 0, 0, 100);
	readonly #recoilPitchSetting = this.createSliderSetting("Recoil Pitch%", 0, 0, 100);

	#spreadName: string | undefined;
	#spreadOrig: Function | undefined;
	#spreadProxy: Function | undefined;

	#recoilName: string | undefined;
	#recoilOrig: Function | undefined;
	#recoilProxy: Function | undefined;

	#isLocal(arg: any): boolean {
		return !!arg?.isPlayer;
	}

	#patchSpread() {
		if (this.#spreadProxy || this.#spreadName) return;
		const spread = findSpreadFunction();
		if (!spread) return;
		const orig = w[spread.name];
		if (typeof orig !== "function") return;
		const proxy = createProxy(orig, {
			apply: (target, thisArg, argArray: any[]) => {
				const value = Reflect.apply(target, thisArg, argArray) as number;
				if (!this.#spreadSetting.value() || !this.#isLocal(argArray[0])) return value;
				return value * (this.#spreadMultiplierSetting.value() / 100);
			},
		});
		this.#spreadName = spread.name;
		this.#spreadOrig = orig;
		this.#spreadProxy = proxy;
		w[spread.name] = proxy;
	}

	#patchRecoil() {
		if (this.#recoilProxy || this.#recoilName) return;
		const recoil = findRecoilFunction();
		if (!recoil) return;
		const orig = w[recoil.name];
		if (typeof orig !== "function") return;
		const proxy = createProxy(orig, {
			apply: (target, thisArg, argArray: any[]) => {
				const result = Reflect.apply(target, thisArg, argArray) as any;
				if (!this.#recoilSetting.value() || !this.#isLocal(argArray[0])) return result;
				if (result && typeof result === "object") {
					const yawMul = this.#recoilYawSetting.value() / 100;
					const pitchMul = this.#recoilPitchSetting.value() / 100;
					if (typeof result.kv === "number") result.kv *= pitchMul;
					if (typeof result.kh === "number") result.kh *= yawMul;
				}
				return result;
			},
		});
		this.#recoilName = recoil.name;
		this.#recoilOrig = orig;
		this.#recoilProxy = proxy;
		w[recoil.name] = proxy;
	}

	#unpatchSpread() {
		if (this.#spreadName && this.#spreadOrig && w[this.#spreadName] === this.#spreadProxy) {
			w[this.#spreadName] = this.#spreadOrig;
		}
		this.#spreadName = undefined;
		this.#spreadOrig = undefined;
		this.#spreadProxy = undefined;
	}

	#unpatchRecoil() {
		if (this.#recoilName && this.#recoilOrig && w[this.#recoilName] === this.#recoilProxy) {
			w[this.#recoilName] = this.#recoilOrig;
		}
		this.#recoilName = undefined;
		this.#recoilOrig = undefined;
		this.#recoilProxy = undefined;
	}

	protected onEnable(): void {
		ready.then(() => {
			if (!this.enabled) return;
			this.#patchSpread();
			this.#patchRecoil();
		});
	}

	protected onDisable(): void {
		this.#unpatchSpread();
		this.#unpatchRecoil();
	}
}
