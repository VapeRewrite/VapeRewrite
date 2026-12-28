import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import {
	findHeliActiveFunction,
	findHeliDeployFunction,
	findUavDeployFunction,
} from "@/utils/discover";
import Refs from "@/utils/refs/game";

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

	#invoke(fn: { name: string; fn: Function }) {
		const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
		Reflect.apply(target, w, []);
	}

	#jammed(player: any): boolean {
		const state = Refs.matchState;
		if (!state || !Array.isArray(state.iem)) return false;
		const team = player.team === 1 ? 1 : 0;
		const ownJam = Number(state.iem[team]) || 0;
		if (ownJam <= 0) return false;
		// In solo modes the same EMP timer is mirrored to both team slots and
		// only jams devices owned by someone else.
		const otherJam = Number(state.iem[1 - team]) || 0;
		if (otherJam > 0 && state.iemOwner && state.iemOwner === player) return false;
		return true;
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		const player = Refs.player;
		if (!player?.alive) return;
		const state = Refs.matchState;
		if (state?.state !== undefined && state.state !== "playing") return;
		if (this.#jammed(player)) return;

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
			if (!heli) return;
			const active = findHeliActiveFunction();
			if (active) {
				try {
					const target = typeof w[active.name] === "function" ? w[active.name] : active.fn;
					if (Reflect.apply(target, w, [player])) return;
				} catch {}
			}
			try {
				this.#invoke(heli);
			} catch {}
		}
	}
}
