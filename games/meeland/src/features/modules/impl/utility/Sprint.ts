import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import Bus from "@/Bus";
import game from "@/utils/refs/game";
import { ready } from "@/hooks/blocksRoomHook";

let prevController;

export default class Sprint extends Mod {
	public name = "Sprint";
	public category = Category.UTILITY;

	#hook(room: any) {
		if (prevController) {
			delete prevController.sprinting;
			prevController.sprinting = false;
		}
		const { controller } = room;
		prevController = controller;
		{
			let value = controller.sprinting;
			Object.defineProperty(controller, "sprinting", {
				get: () => {
					return value || this.enabled;
				},
				set(v) {
					value = v;
					return v;
				},
			});
		}
	}

	@Bus.Subscribe("blocksRoom")
	private onMove(room: any) {
		this.#hook(room);
	}
	protected onEnable(): void {
		ready.then(() => {
			this.#hook(game.blocksRoom);
		});
	}
	protected onDisable(): void {
		if (!prevController) return;
		delete prevController.sprinting;
		prevController.sprinting = false;
	}
}
