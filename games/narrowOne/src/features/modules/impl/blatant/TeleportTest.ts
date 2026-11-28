import { Category, SimpleVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import game from "@/utils/refs/game";
import sendPosSilently from "@/utils/movement/sendPos";
import { CancelableWrapper } from "@vape-rewrite/core";
import type { ServerMove } from "@/events";
import type { Vector3 } from "three";
import { showNotification } from "@vape-rewrite/ui-api";
import teleport from "@/utils/movement/teleport";

export default class TeleportTest extends Mod {
	public name = "TeleportTest";
	public category = Category.BLATANT;

	protected onEnable(): void {
		const {player, onlineInstance: instance} = game;
		if (!instance) return;
		const target = instance
			.getEnemyFlags(player.teamId)
			.toArray()[0]
			.position;
		showNotification("TeleportTest", "Attempting to teleport to enemy flag...", "info");
		teleport(SimpleVec3.fromThreeVec3(target)).then(() => {
			showNotification("TeleportTest", "Teleported!", "info");
		}).catch(reason => {
			console.error("Teleport failed:", reason);
			showNotification("TeleportTest", `Teleport failed!: ${reason}`, "alert");
		});
	}
}
