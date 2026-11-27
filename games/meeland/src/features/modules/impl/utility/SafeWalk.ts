import { Category, createProxy } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import game from "@/utils/refs/game";
import Bus from "@/Bus";
import type { MoveData } from "@/events";

export default class SafeWalk extends Mod {
	public name = "SafeWalk";
	public category = Category.UTILITY;

	@Bus.Subscribe("move")
	private onMove(data: MoveData) {
		data.sneak = true;
	}
}
