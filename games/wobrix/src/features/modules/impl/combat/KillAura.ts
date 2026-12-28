import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, SnapshotData } from "@/events";
import { ensureSnapshotHook } from "@/hooks/snapshotHook";
import {
	findKnifeDrawFunction,
	findKnifeHolsterFunction,
	findRayFunction,
} from "@/utils/discover";
import {
	MELEE_ATTACK_INTERVAL,
	canUseMelee,
	drawMelee,
	getMeleeReach,
	performMeleeHit,
	triggerMeleeSwing,
} from "@/utils/melee";
import Refs from "@/utils/refs/game";
import { bodyPos, eyePos } from "@/utils/vec";

const w = (unsafeWindow ?? window) as any;

export default class KillAura extends Mod {
	name = "KillAura";
	category = Category.COMBAT;

	readonly #rangeSetting = this.createSliderSetting("Range", 4, 1, 15, 0.5);
	#forcedFire = false;
	#target: any;
	#aim: { yaw: number; pitch: number } | undefined;

	#rayName: string | undefined;
	#rayOriginal: Function | undefined;
	#rayWrapper: Function | undefined;

	#meleeOut = false;
	#meleePlayer: any;
	#meleeArms: any;
	#nextMeleeAt = 0;

	#drawName: string | undefined;
	#drawOriginal: Function | undefined;
	#drawWrapper: Function | undefined;
	#holsterName: string | undefined;
	#holsterOriginal: Function | undefined;
	#holsterWrapper: Function | undefined;

	#redirectShot(args: any[]): void {
		const shooter = args[0];
		const target = this.#target;
		if (!shooter?.isPlayer || shooter.isRemote || !target?.alive) return;
		if (!shooter.pos || typeof shooter.pos.x !== "number") return;

		const aim = bodyPos(target);
		const eye = eyePos(shooter);
		const dx = aim.x - eye.x;
		const dy = aim.y - eye.y;
		const dz = aim.z - eye.z;
		const dist = Math.hypot(dx, dy, dz);
		if (dist < 0.001) return;

		const dir = args[2];
		if (!dir || typeof dir !== "object") return;
		dir.x = dx / dist;
		dir.y = dy / dist;
		dir.z = dz / dist;

		// Use the local eye/camera as both hit-ray origin and tracer start so
		// the shot reads as coming from the player's view without moving it.
		const cloneVec = () => {
			if (typeof shooter.pos.clone === "function") {
				const v = shooter.pos.clone();
				if (typeof v.set === "function") v.set(eye.x, eye.y, eye.z);
				else {
					v.x = eye.x;
					v.y = eye.y;
					v.z = eye.z;
				}
				return v;
			}
			return { x: eye.x, y: eye.y, z: eye.z };
		};
		args[1] = cloneVec();
		if (args[4]) args[4] = cloneVec();
	}

	#patchRay(): void {
		if (this.#rayWrapper) return;
		// Cache the original page function before replacing the window property.
		const ray = findRayFunction();
		if (!ray) return;
		const original = w[ray.name];
		if (typeof original !== "function") return;

		const wrapper = (...args: any[]) => {
			try {
				this.#redirectShot(args);
			} catch {}
			return Reflect.apply(original, w, args);
		};

		this.#rayName = ray.name;
		this.#rayOriginal = original;
		this.#rayWrapper = wrapper;
		w[ray.name] = wrapper;
	}

	#restoreRay(): void {
		if (this.#rayName && this.#rayWrapper && w[this.#rayName] === this.#rayWrapper) {
			w[this.#rayName] = this.#rayOriginal;
		}
		this.#rayName = undefined;
		this.#rayOriginal = undefined;
		this.#rayWrapper = undefined;
	}

	#patchMeleeState(): void {
		if (!this.#drawWrapper) {
			const draw = findKnifeDrawFunction();
			const original = draw ? w[draw.name] : undefined;
			if (draw && typeof original === "function") {
				const wrapper = (...args: any[]) => {
					const result = Reflect.apply(original, w, args);
					if (result !== false) this.#meleeOut = true;
					return result;
				};
				this.#drawName = draw.name;
				this.#drawOriginal = original;
				this.#drawWrapper = wrapper;
				w[draw.name] = wrapper;
			}
		}
		if (!this.#holsterWrapper) {
			const holster = findKnifeHolsterFunction();
			const original = holster ? w[holster.name] : undefined;
			if (holster && typeof original === "function") {
				const wrapper = (...args: any[]) => {
					this.#meleeOut = false;
					return Reflect.apply(original, w, args);
				};
				this.#holsterName = holster.name;
				this.#holsterOriginal = original;
				this.#holsterWrapper = wrapper;
				w[holster.name] = wrapper;
			}
		}
	}

	#restoreMeleeState(): void {
		if (
			this.#drawName &&
			this.#drawWrapper &&
			w[this.#drawName] === this.#drawWrapper
		) {
			w[this.#drawName] = this.#drawOriginal;
		}
		if (
			this.#holsterName &&
			this.#holsterWrapper &&
			w[this.#holsterName] === this.#holsterWrapper
		) {
			w[this.#holsterName] = this.#holsterOriginal;
		}
		this.#drawName = undefined;
		this.#drawOriginal = undefined;
		this.#drawWrapper = undefined;
		this.#holsterName = undefined;
		this.#holsterOriginal = undefined;
		this.#holsterWrapper = undefined;
	}

	#stopForcedFire(): void {
		if (!this.#forcedFire) return;
		const player = Refs.player;
		if (player?.input) {
			player.input.fire = false;
			player.input.firePressed = false;
		}
		this.#forcedFire = false;
	}

	#release() {
		this.#target = undefined;
		this.#aim = undefined;
		this.#stopForcedFire();
	}

	#syncMeleeState(player: any): void {
		if (this.#meleePlayer !== player || this.#meleeArms !== player.arms) {
			this.#meleePlayer = player;
			this.#meleeArms = player.arms;
			this.#meleeOut = false;
			this.#nextMeleeAt = 0;
		}
	}

	@Bus.Subscribe("preMove")
	private onPreMove({ ent }: MoveData) {
		const player = ent;
		if (!player?.alive || !player.isPlayer) {
			this.#release();
			this.#meleePlayer = undefined;
			this.#meleeArms = undefined;
			this.#meleeOut = false;
			return;
		}

		this.#syncMeleeState(player);
		ensureSnapshotHook();
		this.#patchRay();
		this.#patchMeleeState();

		const meleeMode = this.#meleeOut || canUseMelee(player);
		const eye = eyePos(player);
		const range = this.#rangeSetting.value();
		const effectiveRange = meleeMode
			? Math.min(range, getMeleeReach(player))
			: range;
		let best: any;
		let bestDist = effectiveRange;

		for (const enemy of Refs.enemies) {
			const target = bodyPos(enemy);
			const dx = target.x - eye.x;
			const dy = target.y - eye.y;
			const dz = target.z - eye.z;
			const dist = Math.hypot(dx, dy, dz);
			if (dist > bestDist) continue;
			bestDist = dist;
			best = enemy;
		}

		if (!best) {
			this.#release();
			return;
		}

		this.#target = best;
		{
			const target = bodyPos(best);
			const dx = target.x - eye.x;
			const dy = target.y - eye.y;
			const dz = target.z - eye.z;
			const flat = Math.hypot(dx, dz);
			this.#aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat) };
		}

		if (meleeMode) {
			this.#stopForcedFire();
			const now = performance.now() / 1000;
			if (now < this.#nextMeleeAt) return;
			drawMelee();
			const hit = performMeleeHit(player, best);
			if (!hit) return;
			this.#nextMeleeAt = now + MELEE_ATTACK_INTERVAL;
			triggerMeleeSwing();
			return;
		}

		// Leave the player's yaw/pitch alone; the ray wrapper redirects the
		// actual shot silently, just like TPAura's hit path.
		if (player.input) {
			player.input.fire = true;
			player.input.firePressed = true;
		}
		this.#forcedFire = true;
	}

	@Bus.Subscribe("snapshot")
	private onSnapshot(data: SnapshotData) {
		const aim = this.#aim;
		if (!aim || !data?.snapshot) return;
		const player = Refs.player;
		if (!player || data.ent !== player) return;
		const s = data.snapshot.s;
		if (!Array.isArray(s) || s.length < 5) return;
		const r3 = (v: number) => Math.round(v * 1000) / 1000;
		s[3] = r3(aim.yaw);
		s[4] = r3(aim.pitch);
	}

	protected onEnable(): void {
		ensureSnapshotHook();
		this.#patchRay();
		this.#patchMeleeState();
	}

	protected onDisable(): void {
		this.#release();
		this.#restoreRay();
		this.#restoreMeleeState();
		this.#meleePlayer = undefined;
		this.#meleeArms = undefined;
		this.#meleeOut = false;
	}

	getTag(): string {
		return `${this.#rangeSetting.value()}m`;
	}
}
