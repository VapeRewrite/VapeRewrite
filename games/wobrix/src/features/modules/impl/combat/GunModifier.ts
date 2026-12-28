import { Category, createProxy, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { ready } from "@/hooks/gameHook";
import {
	findAttachmentStatsFunction,
	findDamageFunction,
	findRecoilFunction,
	findSpreadFunction,
} from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

const HIGHER_IS_BETTER = ["dmg", "rng", "rpm", "magx", "zoom", "mob"] as const;
const LOWER_IS_BETTER = [
	"reload",
	"ads",
	"hip",
	"adsAcc",
	"vrec",
	"hrec",
	"kick",
	"flash",
	"shake",
] as const;
const DEF_FIELDS = [
	"dmg",
	"range",
	"rpm",
	"mag",
	"reload",
	"reloadEmpty",
	"shellTime",
	"spread",
	"recoil",
	"adsTime",
	"adsFov",
	"move",
	"feel",
	"stats",
	"mods",
	"silent",
	"loud",
	"sound",
	"laser",
	"laserG",
	"bipod",
	"pellets",
	"head",
	"legs",
] as const;

function cloneField(value: any): any {
	if (Array.isArray(value)) return value.slice();
	if (value && typeof value === "object") return { ...value };
	return value;
}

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
	readonly #ignoreAttachmentPenaltiesSetting = this.createToggleSetting(
		"Ignore Attachment Penalties",
		true,
	);

	#spreadName: string | undefined;
	#spreadOrig: Function | undefined;
	#spreadProxy: Function | undefined;

	#recoilName: string | undefined;
	#recoilOrig: Function | undefined;
	#recoilProxy: Function | undefined;

	#damageName: string | undefined;
	#damageOrig: Function | undefined;
	#damageProxy: Function | undefined;

	#attachName: string | undefined;
	#attachOrig: Function | undefined;
	#attachProxy: Function | undefined;

	#defOriginals = new WeakMap<object, Record<string, any>>();
	#sanitizedDefs = new Set<any>();

	#isLocal(arg: any): boolean {
		return !!arg?.isPlayer;
	}

	#rememberDef(def: any) {
		if (this.#defOriginals.has(def)) return;
		const snapshot: Record<string, any> = {};
		for (const key of DEF_FIELDS) snapshot[key] = cloneField(def[key]);
		this.#defOriginals.set(def, snapshot);
	}

	#restoreDef(def: any) {
		const snapshot = this.#defOriginals.get(def);
		if (snapshot) {
			for (const key of DEF_FIELDS) def[key] = cloneField(snapshot[key]);
		}
		this.#sanitizedDefs.delete(def);
	}

	#restoreAllDefs() {
		for (const def of [...this.#sanitizedDefs]) this.#restoreDef(def);
	}

	#sanitizeDef(def: any) {
		if (!def || typeof def !== "object" || !def.base || !def.mods) return;
		if (this.#sanitizedDefs.has(def)) return;
		this.#rememberDef(def);
		this.#sanitizedDefs.add(def);

		const base = def.base;
		const flags = def.flags || {};
		const o: Record<string, any> = { ...def.mods };

		// Multipliers >1 on "lower is better" stats are downsides, and <1 on
		// "higher is better" stats are downsides. Clamp those back to neutral.
		for (const key of HIGHER_IS_BETTER) {
			if (typeof o[key] === "number" && o[key] < 1) o[key] = 1;
		}
		for (const key of LOWER_IS_BETTER) {
			if (typeof o[key] === "number" && o[key] > 1) o[key] = 1;
		}
		if (typeof o.tubeAdd === "number" && o.tubeAdd < 0) o.tubeAdd = 0;

		const m = (key: string) => (typeof o[key] === "number" ? o[key] : 1);

		if (Array.isArray(base.dmg)) def.dmg = base.dmg.map((v: number) => v * m("dmg"));
		if (Array.isArray(base.range)) def.range = base.range.map((v: number) => v * m("rng"));
		if (typeof base.rpm === "number") def.rpm = base.rpm * m("rpm");
		if (typeof base.mag === "number") {
			def.mag = base.tube
				? base.mag + (o.tubeAdd || 0)
				: Math.round(base.mag * m("magx"));
		}
		if (typeof base.reload === "number") {
			def.reload = base.reload * m("reload");
			if (typeof base.reloadEmpty === "number") {
				def.reloadEmpty = base.reloadEmpty * m("reload");
			}
		}
		if (base.tube && typeof base.shellTime === "number") {
			def.shellTime = base.shellTime * m("reload");
		}
		if (Array.isArray(base.spread)) {
			def.spread = [base.spread[0] * m("hip"), base.spread[1] * m("adsAcc")];
		}
		if (base.recoil) {
			def.recoil = {
				v: base.recoil.v * m("vrec"),
				h: base.recoil.h * m("hrec"),
				kick: base.recoil.kick * m("kick"),
				rot: base.recoil.rot * m("kick"),
			};
		}

		const scopedOptic = !!base.scope && def.scope === false;
		if (typeof base.adsTime === "number") def.adsTime = base.adsTime * m("ads");
		if (typeof base.adsFov === "number") {
			def.adsFov = Math.max(
				0.12,
				Math.min(1, (scopedOptic ? 0.72 : base.adsFov) / m("zoom")),
			);
		}
		if (typeof base.move === "number") def.move = base.move * m("mob");

		if (base.feel && typeof base.feel === "object") {
			def.feel = {
				...base.feel,
				flash: (base.feel.flash ?? 1) * m("flash"),
				shake: (base.feel.shake ?? 1) * m("shake"),
				smoke: (base.feel.smoke ?? 1) * (flags.silent ? 0.4 : 1),
				spark: Math.round((base.feel.spark ?? 0) * m("flash")),
			};
		}

		if (flags.slug) {
			delete def.pellets;
			def.dmg = [86 * m("dmg"), 46 * m("dmg")];
			def.range = [16 * m("rng"), 52 * m("rng")];
			def.spread = [0.03 * m("hip"), 0.004 * m("adsAcc")];
			def.head = 1.5;
			def.legs = 0.85;
		} else if (base.pellets !== undefined) {
			def.pellets = base.pellets;
		}

		if (flags.silent) {
			def.silent = true;
			def.loud = false;
			def.sound = `${base.sound ?? ""}_s`;
		} else {
			def.silent = base.silent;
			def.loud = base.loud;
			def.sound = base.sound;
		}
		def.laser = flags.laser ? true : base.laser;
		def.laserG = flags.laserg ? true : base.laserG;
		def.bipod = flags.bipod ? true : base.bipod;

		if (base.stats) {
			const clamp = (v: number) => Math.max(0.04, Math.min(1, v));
			const u = (key: string, weight: number) => (1 - m(key)) * weight;
			const f = base.stats;
			def.stats = {
				dmg: clamp(f.dmg * m("dmg")),
				rng: clamp(f.rng * m("rng")),
				rof: clamp(f.rof * m("rpm")),
				acc: clamp(
					f.acc *
						(1 + u("vrec", 0.6) + u("hrec", 0.3) + u("adsAcc", 0.5) + u("hip", 0.2)),
				),
				mob: clamp(f.mob * m("mob") * (1 + u("ads", 0.4))),
			};
		}

		def.mods = o;
	}

	@Bus.Subscribe("postMove")
	private onPostMove({ ent }: MoveData) {
		if (!ent?.alive || !ent.isPlayer) return;
		const arms = ent.arms;
		if (!arms?.slots || typeof arms.cur !== "number") return;

		if (this.#ignoreAttachmentPenaltiesSetting.value()) {
			for (const slot of arms.slots) {
				if (slot?.def) this.#sanitizeDef(slot.def);
			}
		} else {
			this.#restoreAllDefs();
		}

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

	#patchAttachments() {
		if (this.#attachProxy || this.#attachName) return;
		const stats = findAttachmentStatsFunction();
		if (!stats) return;
		const orig = w[stats.name];
		if (typeof orig !== "function") return;
		const proxy = createProxy(orig, {
			apply: (target, thisArg, argArray: any[]) => {
				const result = Reflect.apply(target, thisArg, argArray) as any;
				if (
					this.#ignoreAttachmentPenaltiesSetting.value() &&
					result &&
					typeof result === "object"
				) {
					this.#sanitizeDef(result);
				}
				return result;
			},
		});
		this.#attachName = stats.name;
		this.#attachOrig = orig;
		this.#attachProxy = proxy;
		w[stats.name] = proxy;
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

	#unpatchAttachments() {
		this.#restoreAllDefs();
		if (this.#attachName && this.#attachOrig && w[this.#attachName] === this.#attachProxy) {
			w[this.#attachName] = this.#attachOrig;
		}
		this.#attachName = undefined;
		this.#attachOrig = undefined;
		this.#attachProxy = undefined;
	}

	protected onEnable(): void {
		ready.then(() => {
			if (!this.enabled) return;
			this.#patchSpread();
			this.#patchRecoil();
			this.#patchDamage();
			this.#patchAttachments();
		});
	}

	protected onDisable(): void {
		this.#unpatchSpread();
		this.#unpatchRecoil();
		this.#unpatchDamage();
		this.#unpatchAttachments();
	}
}
