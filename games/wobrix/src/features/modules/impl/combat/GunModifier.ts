import { Category, createProxy, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { ready } from "@/hooks/gameHook";
import { findDamageFunction, findRecoilFunction, findSpreadFunction } from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

export default class GunModifier extends Mod {
	name = "GunModifier";
	category = Category.COMBAT;

	readonly #spreadSetting = this.createToggleSetting("Modify Spread", true);
	readonly #spreadMultiplierSetting = this.createSliderSetting("Spread %", 0, 0, 100);
	readonly #recoilSetting = this.createToggleSetting("Modify Recoil", true);
	readonly #recoilYawSetting = this.createSliderSetting("Recoil Yaw%", 0, 0, 100);
	readonly #recoilPitchSetting = this.createSliderSetting("Recoil Pitch%", 0, 0, 100);
	readonly #infiniteAmmoSetting = this.createToggleSetting("Infinite Ammo", true);
	readonly #instantReloadSetting = this.createToggleSetting("Instant Reload", true);
	readonly #damageSpoofSetting = this.createToggleSetting("Spoof Damage", true);
	readonly #damageMultiplierSetting = this.createSliderSetting("Damage Multiplier %", 200, 1, 1000);

	#spreadName: string | undefined;
	#spreadOrig: Function | undefined;
	#spreadProxy: Function | undefined;

	#recoilName: string | undefined;
	#recoilOrig: Function | undefined;
	#recoilProxy: Function | undefined;

	#damageName: string | undefined;
	#damageOrig: Function | undefined;
	#damageProxy: Function | undefined;

	#isLocal(arg: any): boolean {
		return !!arg?.isPlayer;
	}

	@Bus.Subscribe("postMove")
	private onPostMove({ ent }: MoveData) {
		if (!ent?.alive || !ent.isPlayer) return;
		const arms = ent.arms;
		if (!arms?.slots || typeof arms.cur !== "number") return;

		if (this.#instantReloadSetting.value() && arms.reload) {
			const reload = arms.reload;
			if (reload.tube) {
				const slot = arms.slots[arms.cur];
				if (slot?.def) {
					const add = Math.min(
						Math.max(0, (slot.def.mag ?? 0) - (slot.mag ?? 0)),
						Math.max(0, slot.reserve ?? 0),
					);
					slot.mag = (slot.mag ?? 0) + add;
					slot.reserve = Math.max(0, (slot.reserve ?? 0) - add);
				}
				arms.reload = null;
			} else if (typeof reload.dur === "number") {
				// The weapon update completes the fill once t reaches dur.
				reload.t = reload.dur;
			}
		}

		if (this.#infiniteAmmoSetting.value()) {
			for (const slot of arms.slots) {
				if (!slot?.def) continue;
				slot.mag = slot.def.mag;
				slot.reserve = Math.max(slot.reserve ?? 0, slot.def.reserve ?? 0);
			}
		}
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

	#patchDamage() {
		if (this.#damageProxy || this.#damageName) return;
		const damage = findDamageFunction();
		if (!damage) return;
		const orig = w[damage.name];
		if (typeof orig !== "function") return;
		const proxy = createProxy(orig, {
			apply: (target, thisArg, argArray: any[]) => {
				if (
					this.#damageSpoofSetting.value() &&
					typeof argArray[1] === "number" &&
					argArray[2]?.isPlayer &&
					argArray[2] !== argArray[0]
				) {
					const args = argArray.slice();
					args[1] = argArray[1] * (this.#damageMultiplierSetting.value() / 100);
					return Reflect.apply(target, thisArg, args);
				}
				return Reflect.apply(target, thisArg, argArray);
			},
		});
		this.#damageName = damage.name;
		this.#damageOrig = orig;
		this.#damageProxy = proxy;
		w[damage.name] = proxy;
	}

	#unpatchDamage() {
		if (this.#damageName && this.#damageOrig && w[this.#damageName] === this.#damageProxy) {
			w[this.#damageName] = this.#damageOrig;
		}
		this.#damageName = undefined;
		this.#damageOrig = undefined;
		this.#damageProxy = undefined;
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
			this.#patchDamage();
		});
	}

	protected onDisable(): void {
		this.#unpatchSpread();
		this.#unpatchRecoil();
		this.#unpatchDamage();
	}
}
