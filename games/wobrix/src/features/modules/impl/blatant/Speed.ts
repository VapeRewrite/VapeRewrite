import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";

export default class Speed extends Mod {
	name = "Speed";
	category = Category.BLATANT;

	readonly #speedSetting = this.createSliderSetting("Multiplier", 2, 1, 10, 0.1);

	@Bus.Subscribe("postMove")
	private onPostMove({ ent, dt }: MoveData) {
		if (!ent?.alive || !Number.isFinite(dt) || dt <= 0) return;
		const mult = this.#speedSetting.value();
		// The movement step has already integrated position using its own
		// velocity. Add the missing displacement for this frame instead of
		// scaling `vel` (which would compound every frame and run away).
		const extra = mult - 1;
		ent.pos.x += ent.vel.x * dt * extra;
		ent.pos.z += ent.vel.z * dt * extra;
	}

	getTag(): string {
		return `x${this.#speedSetting.value()}`;
	}
}
