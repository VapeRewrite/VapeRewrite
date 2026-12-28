import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import { findEmpActivateFunction } from "@/utils/discover";
import Refs from "@/utils/refs/game";

const w = (unsafeWindow ?? window) as any;

/**
 * Ignores enemy EMP jamming on the minimap.
 *
 * When the match state is readable (normal page evaluation), the local team's
 * jam timer is cleared every tick, so only the minimap is affected and EMP's
 * other effects still play out. Under a strict CSP the jam timer can't be
 * reached, so enemy EMP activation itself is suppressed while enabled.
 */
export default class AntiJam extends Mod {
	name = "AntiJam";
	category = Category.RENDER;

	#empName: string | undefined;
	#empOriginal: Function | undefined;
	#empWrapper: Function | undefined;

	#clearJam(player: any): boolean {
		const state = Refs.matchState;
		if (!state || !Array.isArray(state.iem)) return false;
		try {
			if (state.online) {
				state.iem[player.team] = 0;
			} else {
				// Offline/solo shares index 0 between both teams' jam state.
				state.iem[0] = 0;
			}
			return true;
		} catch {
			return false;
		}
	}

	#patchEmp(): void {
		if (this.#empWrapper) return;
		const emp = findEmpActivateFunction();
		if (!emp) return;
		const original = w[emp.name];
		if (typeof original !== "function") return;

		const wrapper = (...args: any[]) => {
			const owner = args[0];
			const player = Refs.player;
			if (
				player &&
				owner &&
				typeof owner === "object" &&
				owner !== player &&
				typeof owner.team === "number" &&
				owner.team !== player.team
			) {
				// Ignore enemy EMP call-ins completely.
				return undefined;
			}
			return Reflect.apply(original, w, args);
		};

		this.#empName = emp.name;
		this.#empOriginal = original;
		this.#empWrapper = wrapper;
		w[emp.name] = wrapper;
	}

	#restoreEmp(): void {
		if (this.#empName && this.#empWrapper && w[this.#empName] === this.#empWrapper) {
			w[this.#empName] = this.#empOriginal;
		}
		this.#empName = undefined;
		this.#empOriginal = undefined;
		this.#empWrapper = undefined;
	}

	protected onEnable(): void {
		if (!Refs.matchState) this.#patchEmp();
	}

	protected onDisable(): void {
		this.#restoreEmp();
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		const player = Refs.player;
		if (!player?.alive) return;

		if (this.#clearJam(player)) {
			// State is reachable; prefer the non-invasive timer clear.
			this.#restoreEmp();
			return;
		}
		if (!this.#empWrapper) this.#patchEmp();
	}
}
