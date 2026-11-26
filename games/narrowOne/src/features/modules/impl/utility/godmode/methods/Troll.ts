/**
 * Sends a die action packet, this makes it so no one can hit you and looks funny/
 * @module
 */
import { SubModule } from "@vape-rewrite/core";

import gameRefs, { anyReady } from "@/utils/refs/game";
import type GodMode from "../Godmode";
import type { Player } from "@wq2/narrow-one-types";

let hooked = false;

export default class TrollMode extends SubModule<GodMode> {
	onEnable(): void {
		anyReady.then(() => {
			if (hooked) return;
			const { player } = gameRefs;
			if (!player) return;
			player.sendPerformAction((player.constructor as typeof Player).PlayerAction.DIE);
			hooked = true;
		});
	}
	onDisable(): void {
		if (!hooked) return;
		const { player } = gameRefs;
		player.die(true);
		hooked = false;
	}
}
