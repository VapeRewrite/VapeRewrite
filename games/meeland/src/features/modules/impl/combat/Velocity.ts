import { Category, createProxy } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import game from "@/utils/refs/game";
import { ready } from "@/hooks/blocksRoomHook";

let proto, origKnock: (v: [x?: number, y?: number, z?: number]) => void, hooked = false;

export default class Velocity extends Mod {
	public name = "Velocity";
	public category = Category.COMBAT;

	readonly #hSetting = this.createSliderSetting("Horizontal%", 0, 0, 100, 1);
	readonly #vSetting = this.createSliderSetting("Vertical%", 10, 0, 100, 1);

	get #h(): number {
		return this.#hSetting.value();
	}

	get #v(): number {
		return this.#vSetting.value();
	}

	protected onEnable(): void {
		ready.then(() => {
			proto ??= Object.getPrototypeOf(game.controller);
			origKnock = proto.knock;
			proto.knock = createProxy(origKnock, {
				apply: (target, thisArg, argArray: [v: [x?: number, y?: number, z?: number]]) => {
					const [[x, y, z]] = argArray;
					const [h, v] = [this.#h / 100, this.#v / 100];
					if (h === 0 && v === 0) {
						return;
					}
					return Reflect.apply(target, thisArg, [[x * h, y * v, z * h]]);
				},
			});
			hooked = true;
		});
	}
	protected onDisable(): void {
		if (!hooked || !proto || !origKnock) return;
		proto.knock = origKnock;
		hooked = false;
	}

	getTag(): string {
		return `${this.#h}% ${this.#v}%`;
	}
}
