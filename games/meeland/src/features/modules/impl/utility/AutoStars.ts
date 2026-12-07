/**
 * Automatically claims stars.
 * @module
 */
import game from "@/utils/refs/game";
import { playcanvasReady } from "@/utils/refs/playcanvas";
import sendPacket from "@/utils/sendPacket";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

function claimStars() {
	sendPacket("bw.ad", { k: "stars" });
}

export default class AutoStars extends Mod {
	public name = "AutoStars";
	public category = Category.UTILITY;

	#timeout: number;

	#tick() {
		const { bw: { menu } } = game.blocksRoom;
		const wait: number = menu.adWait("stars");
		console.log(`[AutoStars] wait: ${wait}`);
		if (wait <= 0) claimStars();
		else {
			this.#timeout = setTimeout(() => {
				claimStars();
			}, wait);
		}
	}

	protected onEnable() {
		playcanvasReady.then(() => {
			this.#tick();
		});
	}
	protected onDisable(): void {
		clearTimeout(this.#timeout);
	}
}
