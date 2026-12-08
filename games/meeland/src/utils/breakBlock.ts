import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import { createProxy, SimpleVec3 } from "@vape-rewrite/core";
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
// let oldLeftHeld: boolean, oldHit;
let spoofedHit: Hit;

// function iu() {
// 	oldLeftHeld = room.interact.leftHeld;
// 	if (spoofedHit) {
// 		oldHit = room.interact.hit;
// 		room.interact.hit = spoofedHit;
// 	}
// 	room.interact.leftHeld = true;
// }
function piu(dt: number) {
	// if (oldHit) room.interact.hit = oldHit;
	// if (oldLeftHeld !== undefined) room.interact.leftHeld = oldLeftHeld;
	const orig = room.interact.hit;
	if (spoofedHit) room.interact.hit = spoofedHit;
	room.interact.digging(dt);
	if (spoofedHit) room.interact.hit = orig;
}
export default function tryBreakBlock(pos: SimpleVec3, dt: number, id: number, abort?: AbortController): Promise<void> {
	const { interact } = room;
	return new Promise<void>((res, rej) => {
		abort?.signal.addEventListener("abort", () => {
			interact.stopDig();
			rej("aborted");
		});
		const { dig } = interact;
		// Bus.on("interactUpdate", iu);
		Bus.on("postInteractUpdate", piu);
		if (!dig || dig.x !== pos.x || dig.y !== pos.y || dig.z !== pos.z)
			interact.digging.bind(createProxy(interact, {
				get(target, p, receiver) {
					if (p === "hit") return spoofedHit = {
						x: pos.x,
						y: pos.y,
						z: pos.z,
						id,
						box: [0, 0, 0, 0, 0, 0]
					};
					return Reflect.get(target, p, receiver);
				}
			}))(dt);
	}).finally(() => {
		interact.leftHeld = true;
		// spoofedHit = undefined;
		// Bus.off("interactUpdate", iu);
		Bus.off("postInteractUpdate", piu);
	});
}
