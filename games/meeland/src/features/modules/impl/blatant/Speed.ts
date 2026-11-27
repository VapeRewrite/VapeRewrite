import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import Bus from "@/Bus";
import game from "@/utils/refs/game";
import getMovement from "@/utils/movement/getMoveDir";
import type { MoveData } from "@/events";

export default class Speed extends Mod {
	public name = "Speed";
	public category = Category.BLATANT;

	readonly #speedSetting = this.createSliderSetting("Speed", 10, 0.1, 100, 0.01);
	// readonly #jumpSetting = this.createToggleSetting("Jump");

	get #speed() {
		return this.#speedSetting.value();
	}

	// get #jump() {
	// 	return this.#jumpSetting.value();
	// }

	@Bus.Subscribe("move")
	private onMove(data: MoveData) {
		data.dx *= this.#speed;
		data.dz *= this.#speed;
	}

	getTag(): string {
		return `Normal ${this.#speed.toFixed(2)}`;
	}
}
