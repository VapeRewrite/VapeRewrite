/**
 * Automatically claims stars.
 * @module
 */
import game from "@/utils/refs/game";
import { playcanvasReady } from "@/utils/refs/playcanvas";
import sendPacket from "@/utils/sendPacket";
import { Category, createProxy } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

function claimStars() {
	const { bw: { menu } } = game.blocksRoom;
	const kind = "stars";
	menu._ad = { kind, w: "" };
	sendPacket("bw.ad", { k: kind });
}
let origOn: (type: string, d: unknown) => void;

export default class AutoStars extends Mod {
	public name = "AutoStars";
	public category = Category.UTILITY;

	#timeout: number;

	#tick() {
		const { bw: { menu } } = game.blocksRoom;
		const wait: number = menu.adWait("stars");
		console.log(`[AutoStars] wait: ${wait}`);
		if (wait <= 0) claimStars();
		else this.#timeout = setTimeout(() => {
			claimStars();
		}, wait);
	}

	protected onEnable() {
		playcanvasReady.then(() => {
			const { bw: { menu } } = game.blocksRoom;
			origOn = menu.on;
			menu.on = createProxy(origOn, {
				apply: (target, thisArg, argArray: [type: string, d: unknown]) => {
					const [type, d] = argArray;
					const r = Reflect.apply(target, thisArg, argArray);
					if (type === "bw.profile" && d != null
						&& typeof d === "object") this.#tick();
					return r;
				}
			});
			this.#tick();
		});
	}
	protected onDisable(): void {
		clearTimeout(this.#timeout);
	}
}
