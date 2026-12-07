import Bus from "@/Bus";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "@/utils/refs/game";
import playcanvasRefs from "@/utils/refs/playcanvas";
import sendPacket from "@/utils/sendPacket";
import { Category, SimpleVec3, type ArrayVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

// more copying from the game's source code
/** the first block id past the items (256..1023 are items: items.js) */
export const EXT_BLOCK = 1024;
/** size of the per-id tables below: block ids are 1..255 and EXT_BLOCK..N_BLOCKS - 1 */
export const N_BLOCKS = 2048;

const isBlockId = (id: number) => (id > 0 && id < 256) || (id >= EXT_BLOCK && id < N_BLOCKS);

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

	sendPacket('bk.place', msg);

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

/**
 * @returns all slots that have blocks, sorted by the most amount of blocks.
 */
function getBlockSlots() {
	const { slots }: { slots: ([id: number, amount: number] | null)[] } = room.inv;
	const a = Object.entries(slots).filter(([k, x]) => x !== null && isBlockId(x[0])).sort(([k, [a, b]]) => {
		if (a == null && b == null) return 0;
		return b[1] - a[1];
	});
	const mapped: [k: number, v: [id: number, amount: number]][] = a.map(([k, v]) => [+k, v]);
	return mapped;
}

function getSlot(): number {
	const { slots, sel } = room.inv;
	if (slots[sel] != null && isBlockId(slots[sel][0])) {
		return sel;
	}
	return getBlockSlots()[0]?.[0];
}

export default class Scaffold extends Mod {
	public name = "Scaffold";
	public category = Category.BLATANT;

	@Bus.Subscribe("move")
	private onMove() {
		const pos = game.player.localPosition;
		const target = new SimpleVec3(
			Math.floor(pos.x),
			Math.floor(pos.y - 1),
			Math.floor(pos.z)
		);
		const side = hasNeighbor(target);
		if (side) {
			const slot = getSlot();
			if (!slot) return;
			sendPlace(target, OPPOSITE_FACE[side[0]], slot);
		}
	}
}
