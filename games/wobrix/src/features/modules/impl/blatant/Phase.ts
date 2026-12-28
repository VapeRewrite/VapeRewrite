import { Category, Mod, createProxy } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import { getLocalEntity } from "@/hooks/moveHook";
import { findHorizontalCollisionFunction } from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

/**
 * Ignores horizontal (X/Z) map collisions while still respecting vertical
 * (Y) floor/ceiling collisions, so the player can pass through walls but
 * cannot fall through the floor.
 */
export default class Phase extends Mod {
	name = "Phase";
	category = Category.BLATANT;

	#original: Function | undefined;
	#proxy: Function | undefined;
	#patchedName: string | undefined;

	#install() {
		if (this.#patchedName) return;
		const fn = findHorizontalCollisionFunction();
		if (!fn) return;
		const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
		if (typeof target !== "function") return;
		const proxy = createProxy(target, {
			apply: (original, thisArg, argArray: any[]) => {
				const local = getLocalEntity();
				const pos = argArray[0];
				if (this.enabled && local && pos === local.pos) return undefined;
				return Reflect.apply(original as Function, thisArg, argArray);
			},
		});
		this.#original = target;
		this.#proxy = proxy;
		this.#patchedName = fn.name;
		w[fn.name] = proxy;
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		this.#install();
	}

	protected onEnable(): void {
		this.#install();
	}

	protected onDisable(): void {
		const name = this.#patchedName;
		if (name && this.#proxy && w[name] === this.#proxy && this.#original) {
			w[name] = this.#original;
		}
		this.#original = undefined;
		this.#proxy = undefined;
		this.#patchedName = undefined;
	}
}
