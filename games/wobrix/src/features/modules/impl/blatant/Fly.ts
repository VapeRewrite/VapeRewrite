import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, SnapshotData } from "@/events";
import { getLocalEntity } from "@/hooks/moveHook";
import { ensureSnapshotHook } from "@/hooks/snapshotHook";
import { findCollisionBoxQueryFunction, findHorizontalCollisionFunction } from "@/utils/discover";
import isKeyDown from "@/utils/key";

const SURFACE_CACHE_MS = 1000;

export default class Fly extends Mod {
	name = "Fly";
	category = Category.BLATANT;

	readonly #speedSetting = this.createSliderSetting("Speed", 8, 1, 40, 0.5);
	readonly #surfaceSpoofSetting = this.createToggleSetting("Spoof Surface Position", true);
	readonly #spoofCycleSetting = this.createSliderSetting("Surface Spoof Every", 2, 0.5, 30, 0.1);
	readonly #spoofDownSetting = this.createSliderSetting("Surface Spoof Down", 0.4, 0.05, 10, 0.05);
	readonly #spoofDepthSetting = this.createSliderSetting("Spoof Depth Below Surface", 0.1, 0, 10, 0.05);

	#surfaceY: number | undefined;
	#surfaceAt = 0;

	#resolveSurfaceY(ent: any, now: number): number | undefined {
		if (now - this.#surfaceAt < SURFACE_CACHE_MS) return this.#surfaceY;
		this.#surfaceAt = now;

		const query = findCollisionBoxQueryFunction();
		if (!query) return this.#surfaceY;

		let x0 = ent.pos.x - 160;
		let x1 = ent.pos.x + 160;
		let z0 = ent.pos.z - 160;
		let z1 = ent.pos.z + 160;

		const fl = findHorizontalCollisionFunction();
		if (fl) {
			try {
				const r = 0.36;
				const max = { x: 1e6, y: 0, z: 1e6 };
				const min = { x: -1e6, y: 0, z: -1e6 };
				Reflect.apply(fl.fn, window, [max, r, 1.75]);
				Reflect.apply(fl.fn, window, [min, r, 1.75]);
				if (
					Number.isFinite(max.x) &&
					Number.isFinite(max.z) &&
					Number.isFinite(min.x) &&
					Number.isFinite(min.z) &&
					Math.abs(max.x) < 500 &&
					Math.abs(max.z) < 500 &&
					Math.abs(min.x) < 500 &&
					Math.abs(min.z) < 500 &&
					max.x > min.x &&
					max.z > min.z
				) {
					x0 = min.x - r;
					x1 = max.x + r;
					z0 = min.z - r;
					z1 = max.z + r;
				}
			} catch {
				// keep fallback scan area around the player
			}
		}

		try {
			const boxes = Reflect.apply(query.fn, window, [x0, z0, x1, z1]) as any[];
			let highest = -Infinity;
			for (let i = 0; i < boxes.length; i++) {
				const box = boxes[i];
				if (!box || box.ray || box.inv) continue;
				const y1 = Number(box.y1);
				if (Number.isFinite(y1) && y1 > highest) highest = y1;
			}
			if (Number.isFinite(highest)) this.#surfaceY = highest;
		} catch {
			// leave previous value
		}
		return this.#surfaceY;
	}

	@Bus.Subscribe("postMove")
	private onPostMove({ ent, dt }: MoveData) {
		if (!ent?.alive) return;
		const speed = this.#speedSetting.value();
		const up = isKeyDown("Space");
		const down = isKeyDown("ShiftLeft");
		if (up) ent.pos.y += speed * dt;
		if (down) ent.pos.y -= speed * dt;

		// Cancel the gravity impulse the movement step just applied, keeping the player hovering.
		// Stay off the ground: the movement step snaps a grounded entity back down
		// whenever it is less than a step above the floor, which would cancel climbing.
		ent.vy = 19 * dt;
		ent.onGround = false;
		ent.sprinting = false;
	}

	/**
	 * Only the outbound snapshot is spoofed: the local player stays where they
	 * actually are. Every cycle we snap the reported Y below the highest map
	 * surface, then snap straight back to the real height.
	 */
	@Bus.Subscribe("snapshot")
	private onSnapshot(data: SnapshotData) {
		if (!this.#surfaceSpoofSetting.value()) return;
		const local = getLocalEntity();
		if (!local || data.ent !== local) return;
		const s = data.snapshot?.s;
		if (!Array.isArray(s) || s.length < 3) return;
		if (typeof s[1] !== "number" || !Number.isFinite(s[1])) return;

		const now = performance.now();
		const surfaceY = this.#resolveSurfaceY(local, now);
		if (surfaceY === undefined) return;
		if (s[1] <= surfaceY) return;

		const cycleMs = Math.max(100, this.#spoofCycleSetting.value() * 1000);
		const downMs = Math.max(1, this.#spoofDownSetting.value() * 1000);
		const phase = now % cycleMs;
		if (phase < downMs) {
			s[1] = -99e9;
		}
		// Otherwise leave s[1] as the real height so the server sees the player go back up.
	}

	protected onEnable(): void {
		ensureSnapshotHook();
	}

	getTag(): string {
		return `${this.#speedSetting.value()}m/s`;
	}
}
