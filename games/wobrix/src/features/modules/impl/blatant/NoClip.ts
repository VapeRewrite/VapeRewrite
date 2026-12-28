import { Category, Mod, createProxy } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, TickData } from "@/events";
import { getLocalEntity } from "@/hooks/moveHook";
import {
	findCeilingCollisionFunction,
	findHorizontalCollisionFunction,
} from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

interface CollisionHook {
	name: string;
	original: Function;
	proxy: Function;
	matches: (args: any[]) => boolean;
}

/**
 * Ignores all map collisions (X, Y and Z) for the local player, allowing
 * movement through walls, floors and ceilings.
 */
export default class NoClip extends Mod {
	name = "NoClip";
	category = Category.BLATANT;

	#hooks: CollisionHook[] = [];
	#start: { y: number; vy: number } | undefined;

	#addHook(
		fn: { name: string; fn: Function } | undefined,
		matches: (args: any[]) => boolean,
	) {
		if (!fn || this.#hooks.some((hook) => hook.name === fn.name)) return;
		const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
		if (typeof target !== "function") return;
		const hook: CollisionHook = {
			name: fn.name,
			original: target,
			proxy: () => undefined,
			matches,
		};
		hook.proxy = createProxy(target, {
			apply: (original, thisArg, argArray: any[]) => {
				if (this.enabled && hook.matches(argArray)) return undefined;
				return Reflect.apply(original as Function, thisArg, argArray);
			},
		});
		this.#hooks.push(hook);
		w[fn.name] = hook.proxy;
	}

	#install() {
		const local = () => getLocalEntity();
		this.#addHook(findHorizontalCollisionFunction(), (args) => {
			const entity = local();
			return !!entity && args[0] === entity.pos;
		});
		this.#addHook(findCeilingCollisionFunction(), (args) => {
			const entity = local();
			return !!entity && args[0] === entity;
		});
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		this.#install();
	}

	@Bus.Subscribe("preMove")
	private onPreMove({ ent }: MoveData) {
		if (!ent) return;
		this.#start = { y: ent.pos.y, vy: ent.vy || 0 };
	}

	@Bus.Subscribe("postMove")
	private onPostMove({ ent, dt }: MoveData) {
		const start = this.#start;
		this.#start = undefined;
		if (!ent || !start || !this.enabled) return;

		// Undo the movement step's floor snap/landing response while keeping the
		// gravity integration intact, so the player continues through the floor.
		const gravityVy = start.vy - 19 * dt;
		const desiredY = start.y + gravityVy * dt;
		if (ent.vy === 0 && desiredY < ent.pos.y) {
			ent.pos.y = desiredY;
			ent.vy = gravityVy;
			ent.onGround = false;
		}
	}

	protected onEnable(): void {
		this.#install();
	}

	protected onDisable(): void {
		for (const hook of this.#hooks) {
			if (w[hook.name] === hook.proxy) w[hook.name] = hook.original;
		}
		this.#hooks = [];
		this.#start = undefined;
	}
}
