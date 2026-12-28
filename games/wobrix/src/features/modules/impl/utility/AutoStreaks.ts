import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { SnapshotData, TickData } from "@/events";
import { setDroneDeployInterceptor } from "@/hooks/droneHook";
import { ensureSnapshotHook } from "@/hooks/snapshotHook";
import {
	findDroneExplosionFunction,
	findFpvUseFunction,
	findHeliActiveFunction,
	findHeliDeployFunction,
	findHorizontalCollisionFunction,
	findNetEventFunction,
	findUavDeployFunction,
} from "@/utils/discover";
import Refs from "@/utils/refs/game";
import { bodyPos } from "@/utils/vec";

const w = (unsafeWindow ?? window) as any;

/**
 * Automatically uses UAV and Helicopter killstreaks as soon as they are ready.
 * Airstrike is intentionally left manual: picking a safe target area reliably
 * is difficult without risking teammates.
 */
export default class AutoStreaks extends Mod {
	name = "AutoStreaks";
	category = Category.UTILITY;

	readonly #uavSetting = this.createToggleSetting("Deploy UAV", true);
	readonly #heliSetting = this.createToggleSetting("Deploy Helicopter", true);
	readonly #empSetting = this.createToggleSetting("Deploy EMP", true);
	readonly #droneSetting = this.createToggleSetting("Deploy Kamikaze Drone", true);

	#pendingDroneSpawn:
		| { x: number; y: number; z: number; yaw: number; pitch: number }
		| undefined;

	readonly #droneDeployInterceptor = (owner: any) => {
		if (!this.#droneSetting.value()) return false;
		const player = Refs.player;
		if (!player || owner !== player) return false;
		const target = this.#pickDroneTarget(player);
		if (target) this.#detonateVirtualDrone(player, target);
		// Suppress native local drone creation: it spawns at the camera and can
		// detonate on the owner when they are inside geometry/out of bounds.
		return true;
	};

	@Bus.Subscribe("snapshot")
	private onSnapshot(data: SnapshotData) {
		if (!data.snapshot || data.ent !== Refs.player || !this.#pendingDroneSpawn) return;
		const spawn = this.#pendingDroneSpawn;
		data.snapshot.dr = [spawn.x, spawn.y, spawn.z, spawn.yaw, spawn.pitch];
		this.#pendingDroneSpawn = undefined;
	}

	protected onEnable(): void {
		ensureSnapshotHook();
		setDroneDeployInterceptor(this.#droneDeployInterceptor);
	}

	protected onDisable(): void {
		setDroneDeployInterceptor(undefined);
		this.#pendingDroneSpawn = undefined;
	}

	#invoke(fn: { name: string; fn: Function }, args: any[] = []) {
		const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
		Reflect.apply(target, w, args);
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		const player = Refs.player;
		if (!player?.alive) return;
		const state = Refs.matchState;
		if (state && typeof state.state === "string" && state.state !== "playing") return;

		if (this.#uavSetting.value()) {
			const uav = findUavDeployFunction();
			if (uav) {
				try {
					this.#invoke(uav);
				} catch {}
			}
		}

		if (this.#heliSetting.value()) {
			const heli = findHeliDeployFunction();
			if (heli) {
				const active = findHeliActiveFunction();
				let airborne = false;
				if (active) {
					try {
						const target = typeof w[active.name] === "function" ? w[active.name] : active.fn;
						airborne = !!Reflect.apply(target, w, [player]);
					} catch {}
				}
				if (!airborne) {
					try {
						this.#invoke(heli);
					} catch {}
				}
			}
		}

		if (this.#empSetting.value()) {
			const useStreak = findFpvUseFunction();
			if (useStreak) {
				try {
					// mY(id) handles readiness/consumption for any streak; iem is the EMP.
					this.#invoke(useStreak, ["iem"]);
				} catch {}
			}
		}

		if (this.#droneSetting.value()) this.#handleDrone(player);
	}

	#handleDrone(player: any) {
		const fpv = findFpvUseFunction();
		if (!fpv) return;
		if (!this.#pickDroneTarget(player)) return;
		try {
			// dY("fpv") consumes the streak and runs the use animation; the
			// drone-deploy hook intercepts the native spawn and sends the network
			// replication/damage instead of creating a physical local drone.
			this.#invoke(fpv, ["fpv"]);
		} catch {}
	}

	#detonateVirtualDrone(player: any, target: any) {
		const p = bodyPos(target);
		const r2 = (v: number) => Math.round(v * 100) / 100;
		// One snapshot carries both the drone spawn state (`dr`) and the `dx`
		// explosion event; peers process `dr` before queued events.
		this.#pendingDroneSpawn = {
			x: r2(p.x),
			y: r2(p.y),
			z: r2(p.z),
			yaw: Number.isFinite(player.yaw) ? player.yaw : 0,
			pitch: 0,
		};
		const explosion = findDroneExplosionFunction();
		if (explosion) {
			try {
				const center = target.pos.clone();
				center.set(p.x, p.y, p.z);
				Reflect.apply(explosion.fn, w, [
					center,
					player,
					"Kamikaze drone",
					4.5,
					150,
					-1,
				]);
			} catch {}
		}
		const netFn = findNetEventFunction();
		if (netFn) {
			try {
				Reflect.apply(netFn.fn, w, [
					{
						k: "dx",
						x: r2(p.x),
						y: r2(p.y),
						z: r2(p.z),
						h: 1,
					},
					player,
				]);
			} catch {}
		}
	}

	#isPositionClear(pos: any): boolean {
		if (
			!pos ||
			!Number.isFinite(pos.x) ||
			!Number.isFinite(pos.y) ||
			!Number.isFinite(pos.z)
		)
			return false;
		const fn = findHorizontalCollisionFunction();
		if (!fn) return true;
		try {
			const test = { x: pos.x, y: pos.y, z: pos.z };
			Reflect.apply(fn.fn, w, [test, 0.36, 1.75]);
			return Math.hypot(test.x - pos.x, test.z - pos.z) < 0.05;
		} catch {
			return true;
		}
	}

	#pickDroneTarget(player: any): any | undefined {
		const enemies = Refs.enemies;
		if (!enemies.length) return undefined;
		const entities = Refs.entities;
		const mates = entities.filter(
			(e) => e && e !== player && e.alive && !e.off && e.team === player.team,
		);
		let best: any;
		let bestSafe = false;
		let bestDist = Infinity;
		for (const enemy of enemies) {
			if (!enemy || !this.#isPositionClear(enemy.pos)) continue;
			let minMateSq = Infinity;
			for (const mate of mates) {
				const dx = (mate.pos?.x ?? 0) - (enemy.pos?.x ?? 0);
				const dy = (mate.pos?.y ?? 0) - (enemy.pos?.y ?? 0);
				const dz = (mate.pos?.z ?? 0) - (enemy.pos?.z ?? 0);
				const dSq = dx * dx + dy * dy + dz * dz;
				if (dSq < minMateSq) minMateSq = dSq;
			}
			// Drone blast radius is 4.5 m; prefer targets with no teammate within 6 m.
			const safe = minMateSq >= 36;
			const dx = (enemy.pos?.x ?? 0) - (player.pos?.x ?? 0);
			const dz = (enemy.pos?.z ?? 0) - (player.pos?.z ?? 0);
			const distSq = dx * dx + dz * dz;
			if (
				!best ||
				(safe && !bestSafe) ||
				(safe === bestSafe && distSq < bestDist)
			) {
				best = enemy;
				bestSafe = safe;
				bestDist = distSq;
			}
		}
		return best;
	}
}
