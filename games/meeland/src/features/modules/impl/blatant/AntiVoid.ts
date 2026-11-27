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
	readonly #verticalSpeed = this.createSliderSetting("VerticalSpeed", 10, 0.1, 100, 0.1);
	readonly #distanceSpeed = this.createSliderSetting("MaxDistance", 45, 38, 83);

	get #distance() {
		return this.#distanceSpeed.value();
	}

	@Bus.Subscribe("move")
	onTick(data: MoveData): void {
		if (data.ground) return;
		const predictedY = game.player.localPosition.y - data.dy;
		const distToVoid = Math.abs(VOID_Y - predictedY);
		console.log(`d2v: VOID_Y - ${predictedY} = ${distToVoid}, max distance: ${this.#distance}.`)
		if (distToVoid > this.#distance) {
			return;
		}
		const vSpeed = this.#verticalSpeed.value();
		// force the player to setback
		data.dy = vSpeed;
	}

	getTag(): string {
		// return `Normal ${this.speedSetting.value().toFixed(2)}`;
		return `Flag ${this.#verticalSpeed.value().toFixed(2)}`;
	}
}
