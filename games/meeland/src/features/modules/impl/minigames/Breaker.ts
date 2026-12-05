import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import { Category, createProxy } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
interface Hit {
	x: number;
	y: number;
	z: number;
	id?: number;
	face?: number;
	dist?: number;
	box: Box;
};

function tryBreakBlock(hit: Hit, dt: number) {
	const { interact } = room;
	interact.digging.bind(createProxy(interact, {
		get(target, p, receiver) {
			if (p === "hit") return hit;
			return Reflect.get(target, p, receiver);
		}
	}))(dt);
}

export default class Breaker extends Mod {
	public name = "Breaker";
	public category = Category.MINIGAMES;

	#targets: Hit[] = [];

	@Bus.Subscribe("interactUpdate")
	private onTick(dt: number) {
		if (this.#targets.length > 0) {
			for (const target of this.#targets) tryBreakBlock(target, dt);
			return;
		}
	}
}
