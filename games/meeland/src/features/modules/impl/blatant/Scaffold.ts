import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "@/utils/refs/game";
import playcanvasRefs from "@/utils/refs/playcanvas";
import { Category, SimpleVec3, type ArrayVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

// copied from the game's source code
export const FACE_DX = [1, -1, 0, 0, 0, 0];
export const FACE_DY = [0, 0, 1, -1, 0, 0];
export const FACE_DZ = [0, 0, 0, 0, 1, -1];

// 0 +X east, 1 -X west, 2 +Y top, 3 -Y bottom, 4 +Z south, 5 -Z north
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

function sendPlace(pos: SimpleVec3, face: number, slot: number) {
	room.controller.flushReport();
	room.controller.noteAction();
	const id = room.inv.slots[slot][0];
	const offsetVec = new SimpleVec3(FACE_DX[face], FACE_DY[face], FACE_DZ[face]);
	const { x, y, z } = pos.added(offsetVec);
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
	public name = "BrokenScaffold";
	public category = Category.BLATANT;

	@Bus.Subscribe("move")
	private onMove(data: MoveData) {
		if (data.ground) return;
		const pos = game.player.localPosition;
		const target = new SimpleVec3(
			Math.floor(pos.x),
			pos.y - 0.67,
			Math.floor(pos.z)
		);
		const side = hasNeighbor(target);
		if (side)
			sendPlace(target, side[0], room.inv.sel);
	}
}
