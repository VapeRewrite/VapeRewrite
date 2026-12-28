import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import { findSatelliteActivateFunction } from "@/utils/discover";
import Refs from "@/utils/refs/game";

const w = (unsafeWindow ?? window) as any;
const FALLBACK_REFRESH = 20;
const SATELLITE_LIFE = 1;

/**
 * Keeps the satellite killstreak active for the local player's team, which
 * makes the minimap show every enemy live and facing direction.
 */
export default class Radar extends Mod {
	name = "Radar";
	category = Category.RENDER;

	#sinceFallback = FALLBACK_REFRESH;
	#usedSoloState = false;
	#usedOnlineTeam: number | undefined;

	#viaState(player: any): boolean {
		const state = Refs.matchState;
		if (!state || !Array.isArray(state.sat)) return false;

		try {
			if (state.online) {
				state.sat[player.team] = Math.max(Number(state.sat[player.team]) || 0, SATELLITE_LIFE);
				this.#usedOnlineTeam = player.team;
			} else {
				// Offline/solo uses index 0 and requires the owner to be the local entity.
				state.sat[0] = Math.max(Number(state.sat[0]) || 0, SATELLITE_LIFE);
				state.satOwner = player;
				this.#usedSoloState = true;
			}
			return true;
		} catch {
			return false;
		}
	}

	#activateViaFunction(player: any): void {
		const fn = findSatelliteActivateFunction();
		if (!fn) return;
		try {
			const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
			Reflect.apply(target, w, [player]);
		} catch {}
	}

	@Bus.Subscribe("tick")
	private onTick({ dt }: TickData) {
		const player = Refs.player;
		if (!player?.alive) return;

		if (this.#viaState(player)) {
			this.#sinceFallback = 0;
			return;
		}

		const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
		this.#sinceFallback += step;
		if (this.#sinceFallback < FALLBACK_REFRESH) return;
		this.#sinceFallback = 0;
		this.#activateViaFunction(player);
	}

	protected onDisable(): void {
		this.#sinceFallback = FALLBACK_REFRESH;
		const state = Refs.matchState;
		if (!state || !Array.isArray(state.sat)) return;
		try {
			if (this.#usedSoloState) {
				state.sat[0] = 0;
				state.satOwner = null;
			}
			if (this.#usedOnlineTeam !== undefined) {
				state.sat[this.#usedOnlineTeam] = 0;
			}
		} catch {}
		this.#usedSoloState = false;
		this.#usedOnlineTeam = undefined;
	}
}
