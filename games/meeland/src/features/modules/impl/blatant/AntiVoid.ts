import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import game from "@/utils/refs/game";

const VOID_Y = -20;

export default class AntiVoid extends Mod {
	public name = "AntiVoid";
	public category = Category.BLATANT;

	// readonly speedSetting = this.createSliderSetting("Speed", 10, 0.1, 100, 0.01);
	readonly #speed = this.createSliderSetting("Speed", 10, 0.1, 100, 0.1);
	readonly #distanceSpeed = this.createSliderSetting("MaxDistance", 84.2, 84, 85, 0.1);

	get #distance() {
		return this.#distanceSpeed.value();
	}

	@Bus.Subscribe("move")
	private onTick({o: data}: MoveData): void {
		if (data.ground) return;
		const predictedY = game.player.localPosition.y - data.dy;
		const distToVoid = Math.abs(VOID_Y - predictedY);
		if (distToVoid > this.#distance) {
			return;
		}
		const vSpeed = this.#speed.value();
		// force the player to setback
		data.dx += vSpeed;
		data.dz += vSpeed;
	}

	getTag(): string {
		// return `Normal ${this.speedSetting.value().toFixed(2)}`;
		return `Flag ${this.#speed.value().toFixed(2)}`;
	}
}
