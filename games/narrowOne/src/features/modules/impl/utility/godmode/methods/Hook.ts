/**
 * Hooks `Player.die` so you don't actually die.
 * @module
 */
import { SubModule } from "@vape-rewrite/core";
import { createProxy } from "@vape-rewrite/core";
import type { Player } from "@wq2/narrow-one-types/src/game";

import gameRefs, { anyReady } from "@/utils/refs/game";
import type GodMode from "../Godmode";

let origProto: Player, origDie: Player["die"], hooked = false;

export default class HookMode extends SubModule<GodMode> {
	#hook() {
		if (!origProto || !origDie) return;
		hooked = true;
		origProto.die = createProxy(origProto.die, {
			apply(target, thisArg: Player, argArray: [respawn?: boolean]) {
				if (!thisArg.hasOwnership) return Reflect.apply(target, thisArg, argArray);
				// for some reason, the server acts more like a relay than a server.
				// things you'd expect the server to have authority over (like the player dying),
				// are actually owned by the client.
				thisArg.health = Infinity;
				thisArg.dead = false;
				thisArg.updateHealthUi();
			},
		});
	}
	#unhook() {
		if (!origProto || !origDie || !hooked) return;
		origProto.die = origDie;
		hooked = false;
		const {player} = gameRefs;
		if (!player) return;
		if (player.health === Infinity) player.health = 100;
	}
	onEnable(): void {
		anyReady.then(() => {
			if (hooked) return;
			const { player } = gameRefs;
			origProto = Object.getPrototypeOf(player);
			origDie = origProto.die;
			this.#hook();
		});
	}
	onDisable(): void {
		if (!hooked) return;
		this.#unhook();
	}
}
