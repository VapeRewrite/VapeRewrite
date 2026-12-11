import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import tryBreakBlock from "@/utils/breakBlock";
import game from "@/utils/refs/game";
import { Category, SimpleVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

//#region server/src/shared/blocks/furniture.js
/** the 16 colours (blocks.js COLORS: the wool's) */
const BED_COLORS = [
    'white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray',
    'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'
];
const BED_FIRST = 1470;
const isBed = (id: number) => id >= BED_FIRST && id < BED_FIRST + (BED_COLORS.length * 8);
//#endregion

class Target {
	#breakPromise?: Promise<void>;
	#breakAbort?: AbortController;
	constructor(public pos: SimpleVec3, public id: number) { }

	break() {
		if (!this.#breakPromise) {
			const abort = new AbortController();
			this.#breakPromise = tryBreakBlock(this.pos, this.id, abort);
			this.#breakAbort = abort;
		}
		return this.#breakPromise;
	}
	abortBreak() {
		this.#breakAbort?.abort();
		this.#breakPromise = undefined;
		this.#breakAbort = undefined;
	}
}
export default class Breaker extends Mod {
	public name = "Breaker";
	public category = Category.MINIGAMES;

	#targets: Target[] = [];
	#activeTarget?: Target;

	#findBeds() {
		const reach: number = room.interact.reach();
		const rounded = Math.round(reach);
		const localPos = SimpleVec3.fromFloatVec3(game.player.localPosition).floored();
		x: for (let ox = -rounded; ox < rounded; ox++) {
			for (let oy = -rounded; oy < rounded; oy++) {
				for (let oz = -rounded; oz < rounded; oz++) {
					if (ox === 0 && oy === 0 && oz === 0) continue x;
					const id: number = room.chunks.get(localPos.x + ox, localPos.y + oy, localPos.z + oz);
					if (id === 0) continue;
					if (!isBed(id)) continue;
					const pos = localPos.added(new SimpleVec3(ox, oy, oz));
					const dist = localPos.distanceTo(pos);
					if (dist > reach) continue;
					this.#targets.push(new Target(pos, id));
				}
			}
		}
	}

	protected onDisable(): void {
		this.#targets.forEach(x => x.abortBreak());
		this.#targets.length = 0;
	}

	@Bus.Subscribe("interactUpdate")
	private onTick(dt: number) {
		if (this.#targets.length <= 0) return this.#findBeds();
		// [0] eventually shifts to what was the end of the array
		// since remove the element as soon as we break it
		if (!this.#activeTarget) {
			const target = this.#targets.shift();
			this.#activeTarget = target;
			target.break().catch(() => {/* don't spam errors when aborted */ }).finally(() => {
				this.#activeTarget = undefined;
			});
		}
	}
}
