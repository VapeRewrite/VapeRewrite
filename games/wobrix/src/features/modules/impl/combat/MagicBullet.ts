import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, SnapshotData } from "@/events";
import { ensureSnapshotHook } from "@/hooks/snapshotHook";
import { findRayFunction, getRuntimeEntities } from "@/utils/discover";
import Refs from "@/utils/refs/game";
import { bodyPos, eyePos } from "@/utils/vec";

const w = (unsafeWindow ?? window) as any;
const HIT_ORIGIN_OFFSET = 0.12;
const AIM_HOLD_MS = 150;

interface SnapshotAim {
	yaw: number;
	pitch: number;
	until: number;
}

export default class MagicBullet extends Mod {
	name = "Magic Bullet";
	category = Category.COMBAT;

	readonly #rangeSetting = this.createSliderSetting("Range", 150, 1, 300, 1);

	#aim: SnapshotAim | undefined;
	#rayName: string | undefined;
	#rayOriginal: Function | undefined;
	#rayWrapper: Function | undefined;

	#patchRay(): void {
		if (this.#rayWrapper) return;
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

	#findClosestEnemy(shooter: any, eye: { x: number; y: number; z: number }): any {
		const player = Refs.player ?? shooter;
		if (!player) return undefined;
		const range = this.#rangeSetting.value();
		const candidates = new Set<any>(getRuntimeEntities());
		for (const entity of Refs.entities) candidates.add(entity);
		for (const entity of Refs.enemies) candidates.add(entity);

		let closest: any;
		let closestDist = range;
		for (const enemy of candidates) {
			if (!enemy || enemy === player || enemy === shooter) continue;
			if (!enemy.alive || enemy.off) continue;
			if (enemy.team === player.team) continue;
			if (!enemy.pos || typeof enemy.pos.x !== "number") continue;
			const target = bodyPos(enemy);
			const dist = Math.hypot(target.x - eye.x, target.y - eye.y, target.z - eye.z);
			if (dist < 0.05 || dist > closestDist) continue;
			closestDist = dist;
			closest = enemy;
		}
		return closest;
	}

	#redirectShot(args: any[]): void {
		const shooter = args[0];
		if (!shooter?.isPlayer || shooter.isRemote || shooter.netBot) return;
		const local = Refs.player;
		if (local && shooter !== local) return;

		const eye = eyePos(shooter);
		const enemy = this.#findClosestEnemy(shooter, eye);
		if (!enemy) return;
		const target = bodyPos(enemy);
		const dx = target.x - eye.x;
		const dy = target.y - eye.y;
		const dz = target.z - eye.z;
		const dist = Math.hypot(dx, dy, dz);
		if (dist < 0.001) return;

		const nx = dx / dist;
		const ny = dy / dist;
		const nz = dz / dist;

		// Same approach as TPAura: use the real-player aim direction for the
		// outbound snapshot, but start the hitscan just before the victim so
		// wall geometry in between does not stop the redirected bullet.
		const hitX = target.x - nx * HIT_ORIGIN_OFFSET;
		const hitY = target.y - ny * HIT_ORIGIN_OFFSET;
		const hitZ = target.z - nz * HIT_ORIGIN_OFFSET;

		const origin = args[1];
		if (origin && typeof origin === "object") {
			if (typeof origin.set === "function") origin.set(hitX, hitY, hitZ);
			else {
				origin.x = hitX;
				origin.y = hitY;
				origin.z = hitZ;
			}
		}
		const dir = args[2];
		if (dir && typeof dir === "object") {
			dir.x = nx;
			dir.y = ny;
			dir.z = nz;
		}

		const flat = Math.hypot(dx, dz);
		this.#aim = {
			yaw: Math.atan2(-dx, -dz),
			pitch: Math.atan2(dy, flat),
			until: performance.now() + AIM_HOLD_MS,
		};
	}

	@Bus.Subscribe("preMove")
	private onPreMove(_: MoveData) {
		this.#patchRay();
		ensureSnapshotHook();
	}

	@Bus.Subscribe("snapshot")
	private onSnapshot(data: SnapshotData) {
		const aim = this.#aim;
		if (!aim) return;
		if (performance.now() > aim.until) {
			this.#aim = undefined;
			return;
		}
		if (!data?.snapshot) return;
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
	}

	protected onDisable(): void {
		this.#aim = undefined;
		this.#restoreRay();
	}

	getTag(): string {
		return `${this.#rangeSetting.value()}m`;
	}
}
