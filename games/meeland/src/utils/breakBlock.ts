import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import { createProxy, SimpleVec3 } from "@vape-rewrite/core";

export default function tryBreakBlock(pos: SimpleVec3, id: number, abort?: AbortController): Promise<void> {
	const { interact } = room;
	return new Promise<void>((res, rej) => {
		const spoofedHit = {
			x: Math.floor(pos.x),
			y: Math.floor(pos.y),
			z: Math.floor(pos.z),
			id,
			box: [0, 0, 0, 0, 0, 0],
		};
		// The game's own update runs after "interactUpdate" and calls stopDig() when the left button is not held,
		// which wipes our digging progress every frame. Keep our dig state and put it back after the game's update;
		// instant breaks (creative / 0 hardness) finish before that update, so they already worked.
		let dig: any = null;
		let aborted = false;
		const cleanup = () => {
			aborted = true;
			dig = null;
			Bus.off("interactUpdate", iu);
			Bus.off("postInteractUpdate", piu);
		};
		function iu(dt: number) {
			if (aborted) return;
			const orig = interact.hit;
			interact.hit = spoofedHit;
			try {
				if (dig && interact.dig !== dig) interact.dig = dig;
				interact.digging.bind(createProxy(interact, {
					set(target, p, newValue, receiver) {
						// this is only sent in the success path
						if (p === "breakWait") {
							cleanup();
							res();
						}
						return Reflect.set(target, p, newValue, receiver);
					},
				}))(dt);
				dig = interact.dig;
			} finally {
				interact.hit = orig;
			}
		}
		function piu() {
			if (aborted || !dig) return;
			if (interact.dig !== dig) {
				interact.dig = dig;
				room.held.swinging = true;
				room.overlays.cracks(dig.total > 0 ? dig.t / dig.total : 0, dig);
			}
		}
		abort?.signal.addEventListener("abort", () => {
			const wasDigging = dig && interact.dig === dig;
			cleanup();
			if (wasDigging) interact.stopDig();
			rej("aborted");
		});
		Bus.on("interactUpdate", iu);
		Bus.on("postInteractUpdate", piu);
	});
}
