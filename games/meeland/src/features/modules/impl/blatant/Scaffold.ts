import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "@/utils/refs/game";
import playcanvasRefs from "@/utils/refs/playcanvas";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

function sendPlace(x: number, y: number, z: number, slot: number) {
	room.controller.flushReport();
	room.controller.noteAction();
	const id = room.inv.slots[slot][0];
	const rot = -1;
	const msg = { x, y, z, f: /*block face*/ 5, i: slot, h: /*top ? 1 : */0, r: rot };
	playcanvasRefs.application.fire('NetworkManager:Send', 'bk.place', msg);
	room.chunks.setBlock(x, y, z, id);
}

export default class Scaffold extends Mod {
	public name = "Scaffold";
	public category = Category.BLATANT;

	@Bus.Subscribe("move")
	private onMove(data: MoveData) {
		if (data.ground) return;
		const pos = game.player.localPosition;
		sendPlace(pos.x, pos.y - 1, pos.z, room.inv.sel);
	}
}
