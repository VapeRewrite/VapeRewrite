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
export const OPPOSITE_FACE: number[] = [
	1, // 0 (+X) -> 1 (-X)
	0, // 1 (-X) -> 0 (+X)
	3, // 2 (+Y) -> 3 (-Y)
	2, // 3 (-Y) -> 2 (+Y)
	5, // 4 (+Z) -> 5 (-Z)
	4  // 5 (-Z) -> 4 (+Z)
];
// from the game's source code
const FEET = 0.85;
//Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(REPLACEABLE))).filter(([k, x]) => x == 1))
const REPLACEABLE = {
	15: 1,
	16: 1,
	80: 1,
	81: 1,
	82: 1,
	83: 1,
	84: 1,
	85: 1,
	86: 1,
	87: 1,
	89: 1,
	90: 1,
	92: 1,
	93: 1,
	94: 1
};

function sendPlace(pos: SimpleVec3, face: number, slot: number) {
	room.controller.flushReport();
	room.controller.noteAction();

	const id = room.inv.slots[slot][0];

	const { x, y, z } = pos;

	const msg = {
		x,
		y,
		z,
		f: face,
		i: slot,
		h: 0,
		r: -1
	};

	playcanvasRefs.application.fire('NetworkManager:Send', 'bk.place', msg);

	room.chunks.setBlock(pos.x, pos.y, pos.z, id);
}

function hasNeighbor(at: SimpleVec3): [i: number, offset: ArrayVec3] | undefined {
	for (const [i, offset] of Object.entries(FACE_OFFSETS)) {
		const [ox, oy, oz] = offset;
		const vec = new SimpleVec3(ox, oy, oz);
		const added = at.added(vec);
		const block = room.chunks.get(added.x, added.y, added.z);
		if (room.interact.bodyIn(block, added.x, added.y, added.z)) continue;
		if (block !== 0 || REPLACEABLE[block]) return [+i, offset];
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
		const pos = game.player.localPosition;
		const target = new SimpleVec3(
			Math.floor(pos.x),
			Math.floor(pos.y - 1),
			Math.floor(pos.z)
		);
		const side = hasNeighbor(target);
		if (side) {
			const opposite = OPPOSITE_FACE[side[0]];
			console.log("target=", target, "side=", side, "opposite=", opposite, "localPosition=", pos);
			sendPlace(target, opposite, room.inv.sel);
		}
	}
}
