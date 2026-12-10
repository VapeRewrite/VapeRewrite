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

export default function tryBreakBlock(pos: SimpleVec3, id: number, abort?: AbortController): Promise<void> {
	const { interact } = room;
	return new Promise<void>((res, rej) => {
		spoofedHit = {
			x: Math.floor(pos.x),
			y: Math.floor(pos.y),
			z: Math.floor(pos.z),
			id,
			box: [0, 0, 0, 0, 0, 0]
		};
		function iu(dt: number) {
			if (!spoofedHit) return;
			const orig = room.interact.hit;
			const origBreakWait = room.interact.breakWait;
			if (spoofedHit) room.interact.hit = spoofedHit;
			room.interact.digging(dt);
			if (spoofedHit) room.interact.hit = orig;
			if (room.interact.breakWait > origBreakWait) {
				res();
				Bus.off("interactUpdate", iu);
			}
		}
		abort?.signal.addEventListener("abort", () => {
			interact.stopDig();
			rej("aborted");
			Bus.off("interactUpdate", iu);
		});
		Bus.on("interactUpdate", iu);
		// Bus.on("postInteractUpdate", piu);
	}).finally(() => {
		spoofedHit = undefined;
		// Bus.off("postInteractUpdate", piu);
	});
}
