import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import game from "@/utils/refs/game";
import isKeyDown from "@/utils/input/key";
import type { MoveData } from "@/events";


export default class Fly extends Mod {
	public name = "Fly";
	public category = Category.BLATANT;

	// readonly speedSetting = this.createSliderSetting("Speed", 10, 0.1, 100, 0.01);
	readonly verticalSpeedSetting = this.createSliderSetting("VerticalSpeed", 10, 0.1, 100, 0.1);

	@Bus.Subscribe("move")
	private onTick(data: MoveData): void {
		const vSpeed = this.verticalSpeedSetting.value();
		let yVelocity = 0;
		const [up, down] = [isKeyDown("Space"), isKeyDown("Shift")];
		if (up && !down) {
			yVelocity = vSpeed;
		} else if (down && !up) {
			yVelocity = -vSpeed;
		}
		data.dy = yVelocity;
	}

	getTag(): string {
		// return `Normal ${this.speedSetting.value().toFixed(2)}`;
		return "Normal";
	}
}
