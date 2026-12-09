import { createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";
//import HighJump from "@/features/modules/impl/blatant/HighJump";

//{ dx: 0, dy: 0, dz: 0, ground: false, sneak: false, step: STEP, hitX: false, hitY: false, hitZ: false, ceiling: false }
let controller, origO/*, origServerMove*/;

Bus.on("blocksRoom", blocksRoom => {
	controller = blocksRoom.controller;
	origO = controller._o;
	// origServerMove = controller.onServerMove;
	console.log(controller, origO);
	controller._o = createProxy(origO, {
		get(target, p, receiver) {
			const t = target;
			return Reflect.get(target, p, receiver);
		},
		set(t, p, v, r) {
			const ret = Reflect.set(t, p, v, r);
			if (p === "step") { // this is the last property they modify in `update(dt)`
				Bus.emit("move", t);
			}
			return ret;
		}
	});
	// type ServerMove = [x: number, y: number, z: number, yaw: number, kind: number, syncId: number];
	// controller.onServerMove = createProxy(origServerMove, {
	// 	apply(target, thisArg, argArray: [d: ServerMove]) {
	// 		HighJump.onServerMove(argArray[0]);
	// 		return Reflect.apply(target, thisArg, argArray);
	// 	},
	// }, ["call"]);
	// const cbs = GameGlobals.playerEntity._callbacks.get("NetworkManager:SetPosition");
	// // in the case of the callback being registered before we patch the method,
	// // we need to replace this in order for it to actually be called.
	// if (cbs) for (const cb of cbs) {
	// 	if (cb.callback === origServerMove) cb.callback = controller.onServerMove;
	// }
});
