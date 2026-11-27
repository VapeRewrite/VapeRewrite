import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "@/utils/refs/game";
import playcanvasRefs from "@/utils/refs/playcanvas";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

/**
 * @param target player's session ID
 */
function sendHit(target: string) {
	playcanvasRefs.application.fire("NetworkManager:Send", "bk.hit", {t: target});
	room.held.swing();
    room.swingArm(false);
    room.audio?.play('swing', { volume: 0.7 });
    room.audio?.play('hit', { delay: 0.03 });
    room.controller.noteAction();
}

export default class KillAura extends Mod {
	public name = "KillAura";
	public category = Category.BLATANT;

	readonly #rangeSetting = this.createSliderSetting("Range", 15, 3, 99, 1);

	get #range() {
		return this.#rangeSetting.value();
	}

	@Bus.Subscribe("interactUpdate")
	private onTick() {
		const localPos = game.player.position;
		for (const [sid, p] of room.remotes) {
			const dist = localPos.distance(p);
			if (dist >= this.#range) continue;
			sendHit(sid);
		}
	}
}
