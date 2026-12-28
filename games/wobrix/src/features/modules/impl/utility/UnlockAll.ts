import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import {
	findAccountApplyFunction,
	findAccountRefreshFunction,
	findArsenalRefreshFunction,
	findArsenalTouchFunction,
	findLoadProgressFunction,
	findSaveSnapshotFunction,
	type MovementFunction,
} from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

// Matches the game's own clamps in the save loader.
const MAX_MK = 10_000_000;
const MAX_PX = 100_000_000;
const HIGH = 1_000_000_000;

interface ProgressBackup {
	mk: number;
	px: number;
	wxp: Record<string, number>;
	k: Record<string, number>;
	h: Record<string, number>;
	ch: Record<string, number>;
	cm: string[];
}

function pageFunction(fn: MovementFunction): Function {
	const current = w[fn.name];
	return typeof current === "function" ? current : fn.fn;
}

function makeHighProxy(): any {
	// Existing keys are overwritten to HIGH before this prototype is used; the
	// proxy covers every key the game has not created yet (new weapons, skins,
	// challenges, etc.) without needing to know the item registry up-front.
	const base = Object.create(Object.prototype);
	return new Proxy(base, {
		get(target, prop, receiver) {
			if (typeof prop !== "string") return Reflect.get(target, prop, receiver);
			if (prop in target) return Reflect.get(target, prop, receiver);
			if (prop === "toJSON" || prop === "then") return undefined;
			return HIGH;
		},
	});
}

/**
 * Removes client-side loadout/progression locks while enabled.
 *
 * The game keeps all unlock gates in client code (weapon XP/levels, account
 * level for perks and killstreaks, knife-kill count for melee, weapon-level /
 * kill skins, challenge-based characters). Rather than patching minified gate
 * functions, this module raises the underlying progress state and wraps the
 * account payload setter so every gate naturally evaluates as unlocked.
 * Loadout edits the player makes while enabled are preserved on disable;
 * progression (levels, XP, challenges) is restored.
 */
export default class UnlockAll extends Mod {
	name = "UnlockAll";
	category = Category.UTILITY;

	#enabled = false;
	#applied = false;
	#lastCheck = 0;

	#backup: ProgressBackup | undefined;

	#patchedObjects = new Set<any>();
	#protoRestores: { obj: any; proto: any }[] = [];
	#filterRestores: { arr: any[]; hadOwn: boolean; descriptor?: PropertyDescriptor }[] = [];

	#accountName: string | undefined;
	#accountOriginal: Function | undefined;
	#accountWrapper: Function | undefined;
	#levelOriginals = new Map<any, any>();

	protected onEnable(): void {
		this.#enabled = true;
		this.#applied = false;
		this.#lastCheck = 0;
		this.#applyAll();
	}

	protected onDisable(): void {
		this.#enabled = false;
		this.#restoreAccount();
		this.#restorePatches();
		this.#restoreProgress();
		this.#refreshUi();
		this.#applied = false;
		this.#backup = undefined;
		this.#levelOriginals.clear();
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		if (!this.#enabled) return;
		const now = performance.now();
		if (now - this.#lastCheck < 500) return;
		this.#lastCheck = now;
		this.#maintain();
	}

	#applyAll() {
		this.#patchAccount();
		const snapshotFn = findSaveSnapshotFunction();
		const loadFn = findLoadProgressFunction();
		if (!snapshotFn || !loadFn) return;
		this.#applyProgress(snapshotFn, loadFn);
		this.#refreshUi();
	}

	#readSnapshot(snapshotFn: MovementFunction): any | undefined {
		try {
			const snap = Reflect.apply(pageFunction(snapshotFn), w, []);
			if (snap && typeof snap === "object") return snap;
		} catch {}
		return undefined;
	}

	#applyProgress(snapshotFn: MovementFunction, loadFn: MovementFunction) {
		const snap = this.#readSnapshot(snapshotFn);
		if (!snap) return;

		if (!this.#backup) {
			this.#backup = {
				mk: Number(snap.mk) || 0,
				px: Number(snap.px) || 0,
				wxp: { ...(snap.wxp || {}) },
				k: { ...(snap.k || {}) },
				h: { ...(snap.h || {}) },
				ch: { ...(snap.ch || {}) },
				cm: Array.isArray(snap.cm) ? [...snap.cm] : [],
			};
		}

		const boosted = {
			...snap,
			v: Math.min(6, Math.max(1, Number(snap.v) || 6)),
			mk: MAX_MK,
			px: MAX_PX,
		};
		try {
			Reflect.apply(pageFunction(loadFn), w, [boosted, false]);
		} catch {
			return;
		}

		const fresh = this.#readSnapshot(snapshotFn);
		if (!fresh) return;
		this.#patchProgressObjects(fresh);
		this.#applied = true;
	}

	#patchProgressObjects(snap: any) {
		this.#patchHighObject(snap.wxp);
		this.#patchHighObject(snap.k);
		this.#patchHighObject(snap.h);
		this.#patchHighObject(snap.ch);
		this.#patchChallengeMaps(snap.cm);
	}

	#patchHighObject(obj: any) {
		if (!obj || typeof obj !== "object") return;
		try {
			if (!this.#patchedObjects.has(obj)) {
				const proto = Object.getPrototypeOf(obj);
				this.#protoRestores.push({ obj, proto });
				Object.setPrototypeOf(obj, makeHighProxy());
				this.#patchedObjects.add(obj);
			}
			for (const key of Object.keys(obj)) {
				if (obj[key] !== HIGH) obj[key] = HIGH;
			}
		} catch {}
	}

	#patchChallengeMaps(cm: any) {
		if (!Array.isArray(cm)) return;
		const existing = this.#filterRestores.find((entry) => entry.arr === cm);
		if (existing) return;
		try {
			const descriptor = Object.getOwnPropertyDescriptor(cm, "filter");
			Object.defineProperty(cm, "filter", {
				configurable: true,
				writable: true,
				value: () => ({ length: HIGH }),
			});
			this.#filterRestores.push({
				arr: cm,
				hadOwn: descriptor !== undefined,
				descriptor,
			});
		} catch {}
	}

	#maintain() {
		if (!this.#applied) {
			this.#applyAll();
			return;
		}
		this.#patchAccount();

		const snapshotFn = findSaveSnapshotFunction();
		const loadFn = findLoadProgressFunction();
		if (!snapshotFn || !loadFn) return;
		const snap = this.#readSnapshot(snapshotFn);
		if (!snap) return;

		if ((Number(snap.mk) || 0) < MAX_MK || (Number(snap.px) || 0) < MAX_PX) {
			this.#applyProgress(snapshotFn, loadFn);
			return;
		}

		const objectsOk =
			this.#patchedObjects.has(snap.wxp) &&
			this.#patchedObjects.has(snap.k) &&
			this.#patchedObjects.has(snap.h) &&
			this.#patchedObjects.has(snap.ch) &&
			(!Array.isArray(snap.cm) ||
				this.#filterRestores.some((entry) => entry.arr === snap.cm));
		if (!objectsOk) {
			// A cloud merge or save reload replaced the progress containers.
			this.#patchProgressObjects(snap);
		} else {
			// Any newly-created key (e.g. new challenge/weapon progress) needs high.
			this.#patchHighObject(snap.wxp);
			this.#patchHighObject(snap.k);
			this.#patchHighObject(snap.h);
			this.#patchHighObject(snap.ch);
		}
	}

	#patchAccount() {
		if (this.#accountWrapper) return;
		const applyFn = findAccountApplyFunction();
		if (!applyFn) return;
		const original = w[applyFn.name];
		if (typeof original !== "function") return;

		const wrapper = (...args: any[]) => {
			let levelObject: any;
			try {
				if (this.#enabled) {
					const data = args[0];
					const level = data?.level;
					if (level && typeof level === "object") {
						levelObject = level;
						if (!this.#levelOriginals.has(level)) {
							this.#levelOriginals.set(level, level.xp);
						}
						level.xp = HIGH;
					}
				}
			} catch {}
			try {
				return Reflect.apply(original, w, args);
			} finally {
				if (levelObject) {
					// Keep the boosted value while enabled; restoreAccount puts it back.
					try {
						levelObject.xp = HIGH;
					} catch {}
				}
				this.#refreshUi();
			}
		};

		this.#accountName = applyFn.name;
		this.#accountOriginal = original;
		this.#accountWrapper = wrapper;
		w[applyFn.name] = wrapper;

		// Apply to an already-loaded session (the wrapper boosts the fresh payload).
		const refresh = findAccountRefreshFunction();
		if (refresh) {
			try {
				Reflect.apply(pageFunction(refresh), w, []);
			} catch {}
		}
	}

	#restoreAccount() {
		if (
			this.#accountName &&
			this.#accountWrapper &&
			w[this.#accountName] === this.#accountWrapper
		) {
			w[this.#accountName] = this.#accountOriginal;
		}
		this.#accountName = undefined;
		this.#accountOriginal = undefined;
		this.#accountWrapper = undefined;

		for (const [level, xp] of this.#levelOriginals) {
			try {
				level.xp = xp;
			} catch {}
		}
	}

	#restorePatches() {
		for (const { obj, proto } of this.#protoRestores) {
			try {
				Object.setPrototypeOf(obj, proto);
			} catch {}
		}
		this.#protoRestores = [];
		this.#patchedObjects.clear();

		for (const entry of this.#filterRestores) {
			try {
				if (entry.hadOwn && entry.descriptor) {
					Object.defineProperty(entry.arr, "filter", entry.descriptor);
				} else {
					delete (entry.arr as any).filter;
				}
			} catch {}
		}
		this.#filterRestores = [];
	}

	#restoreProgress() {
		const backup = this.#backup;
		if (!backup) return;
		const snapshotFn = findSaveSnapshotFunction();
		const loadFn = findLoadProgressFunction();
		if (!snapshotFn || !loadFn) return;
		const snap = this.#readSnapshot(snapshotFn);
		if (!snap) return;

		// Preserve loadout/cfg/ws edits made while enabled, restore progress.
		const restored = {
			...snap,
			v: Math.min(6, Math.max(1, Number(snap.v) || 6)),
			mk: backup.mk,
			px: backup.px,
			wxp: { ...backup.wxp },
			k: { ...backup.k },
			h: { ...backup.h },
			ch: { ...backup.ch },
			cm: [...backup.cm],
		};
		try {
			Reflect.apply(pageFunction(loadFn), w, [restored, false]);
		} catch {}

		const touch = findArsenalTouchFunction();
		if (touch) {
			try {
				Reflect.apply(pageFunction(touch), w, []);
			} catch {}
		}
	}

	#refreshUi() {
		const refresh = findArsenalRefreshFunction();
		if (!refresh) return;
		try {
			Reflect.apply(pageFunction(refresh), w, []);
		} catch {}
	}
}
