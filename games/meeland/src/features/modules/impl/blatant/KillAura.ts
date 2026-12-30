import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import findTargets from "@/utils/findTargets";
import { isTeammate } from "@/utils/team";
import sendPacket from "@/utils/sendPacket";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

/**
 * @param target player's session ID
 */
function sendHit(target: string) {
	if (!room.mayHit(target)) return;
	sendPacket("bk.hit", { t: target });
	room.held.swing();
    room.swingArm(false);
    room.audio?.play('swing', { volume: 0.7 });
    room.audio?.play('hit', { delay: 0.03 });
    room.controller.noteAction();
}

// copied from server/src/shared/blocks/physics.js

const REACH = 5;

// copied from src/game/modes/blocks/game/interact.js
/** players are hit within this far of the eye (m; the server allows a little more: REACH - 1.5 + 1.4, the lag) */
const HIT_REACH = REACH - 1.5 + 1.4; // 4.9
// `0.6` -> `1.4` since their catgpt literally documented that server allows 1.4 instead of `0.6`.

export default class KillAura extends Mod {
	public name = "KillAura";
	public category = Category.BLATANT;

	readonly #rangeSetting = this.createSliderSetting("Range", HIT_REACH, HIT_REACH, 9, 0.1);

	get #range() {
		return this.#rangeSetting.value();
	}

	@Bus.Subscribe("interactUpdate")
	private onTick() {
		findTargets(this.#range).forEach(({sessionId: sid}) => {
			if (!isTeammate(sid)) sendHit(sid);
		});
	}
}
