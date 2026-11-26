/**
 * Sends a die action packet, this makes it so no one can hit you and looks funny/
 * @module
 */
import { SubModule } from "@vape-rewrite/core";

import gameRefs, { anyReady } from "@/utils/refs/game";
import type GodMode from "../Godmode";
import type { Player } from "@wq2/narrow-one-types";
import Bus from "@/Bus";
import type { SpawnData } from "@/events";

let hooked = false;

export default class TrollMode extends SubModule<GodMode> {
	#hook() {
		if (hooked) return;
		const { player } = gameRefs;
		if (!player) return;
		player.sendPerformAction((player.constructor as typeof Player).PlayerAction.DIE);
		hooked = true;
	}
	onEnable(): void {
		anyReady.then(this.#hook);
	}

	@Bus.Subscribe("receivedSpawn")
	private onSpawn(data: SpawnData) {
		if (!data.player.hasOwnership) return;
		hooked = false; // useless
		this.#hook();
	}

	onDisable(): void {
		if (!hooked) return;
		const { player } = gameRefs;
		player.die(true);
		hooked = false;
	}
}
