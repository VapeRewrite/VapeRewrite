import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import {
	findFpvUseFunction,
	findHeliActiveFunction,
	findHeliDeployFunction,
	findUavDeployFunction,
	getRuntimeDrones,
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
		const localDrone = getRuntimeDrones().find(
			(d) => d && d.owner === player && d.local && !d.dead,
		);
		if (localDrone) {
			if (localDrone.boom) return;
			const target = this.#pickDroneTarget(player);
			if (!target) return;
			try {
				const p = bodyPos(target);
				if (typeof localDrone.pos?.set === "function") {
					localDrone.pos.set(p.x, p.y, p.z);
				} else if (localDrone.pos) {
					localDrone.pos.x = p.x;
					localDrone.pos.y = p.y;
					localDrone.pos.z = p.z;
				}
				if (typeof localDrone.vel?.set === "function") localDrone.vel.set(0, 0, 0);
				localDrone.boom = true;
			} catch {}
			return;
		}

		const fpv = findFpvUseFunction();
		if (!fpv) return;
		try {
			// mY("fpv") checks QW.ks.fpv and the killstreak slot state itself.
			this.#invoke(fpv, ["fpv"]);
		} catch {}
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
