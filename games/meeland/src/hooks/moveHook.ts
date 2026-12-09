import { createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";

//{ dx: 0, dy: 0, dz: 0, ground: false, sneak: false, step: STEP, hitX: false, hitY: false, hitZ: false, ceiling: false }
let controller, origO;

Bus.on("blocksRoom", blocksRoom => {
	controller = blocksRoom.controller;
	origO = controller._o;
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
});
