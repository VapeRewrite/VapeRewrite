import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "@/utils/refs/game";
import playcanvasRefs from "@/utils/refs/playcanvas";
import { Category, SimpleVec3, type ArrayVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

export const FACE_OFFSETS: ArrayVec3[] = [
	[
		1,
		0,
		0
	],
	[
		-1,
		0,
		0
	],
	[
		0,
		1,
		0
	],
	[
		0,
		-1,
		0
	],
	[
		0,
		0,
		1
	],
	[
		0,
		0,
		-1
	]
];

function sendPlace(x: number, y: number, z: number, face: number, slot: number) {
	room.controller.flushReport();
	room.controller.noteAction();
	const id = room.inv.slots[slot][0];
	const rot = -1;
	const msg = { x, y, z, f: face, i: slot, h: 0, r: rot };
	playcanvasRefs.application.fire('NetworkManager:Send', 'bk.place', msg);
	room.chunks.setBlock(x, y, z, id);
}

function hasNeighbor(at: SimpleVec3): [i: number, offset: ArrayVec3] | undefined {
	for (const [i, offset] of Object.entries(FACE_OFFSETS)) {
		const [ox, oy, oz] = offset;
		const vec = new SimpleVec3(ox, oy, oz);
		const added = at.added(vec);
		const block = room.chunks.get(added.x, added.y, added.z);
		if (block !== 0) return [+i, offset];
	}
	return undefined;
}

// function scanForNeighbors() {
// 	for (const [ox, oy, oz] of FACE_OFFSETS) {
// 	}
// }

export default class Scaffold extends Mod {
	public name = "Scaffold";
	public category = Category.BLATANT;

	@Bus.Subscribe("move")
	private onMove(data: MoveData) {
		if (data.ground) return;
		const pos = game.player.localPosition;
		const target = new SimpleVec3(
			Math.round(pos.x),
			Math.round(pos.y - 0.5),
			Math.round(pos.z)
		);
		const side = hasNeighbor(target);
		if (side)
			sendPlace(target.x, target.y, target.z, side[0], room.inv.sel);
	}
}
