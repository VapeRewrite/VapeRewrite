import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import isKeyDown from "@/utils/key";

export default class Fly extends Mod {
	name = "Fly";
	category = Category.BLATANT;

	readonly #speedSetting = this.createSliderSetting("Speed", 8, 1, 40, 0.5);

	@Bus.Subscribe("postMove")
	private onPostMove({ ent, dt }: MoveData) {
		if (!ent?.alive) return;
		const speed = this.#speedSetting.value();
		const up = isKeyDown("Space");
		const down = isKeyDown("ShiftLeft");
		if (up) ent.pos.y += speed * dt;
		if (down) ent.pos.y -= speed * dt;

		// Cancel the gravity impulse the movement step just applied, keeping the player hovering.
		// Stay off the ground: the movement step snaps a grounded entity back down
		// whenever it is less than a step above the floor, which would cancel climbing.
		ent.vy = 19 * dt;
		ent.onGround = false;
		ent.sprinting = false;
	}

	getTag(): string {
		return `${this.#speedSetting.value()}m/s`;
	}
}
