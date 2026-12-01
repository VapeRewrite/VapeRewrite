import { createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";

//{ dx: 0, dy: 0, dz: 0, ground: false, sneak: false, step: STEP, hitX: false, hitY: false, hitZ: false, ceiling: false }
let kcc, origUpdate: (dt: number) => void;

Bus.on("rivalsRoom", blocksRoom => {
	kcc = blocksRoom.fps.kcc;
	origUpdate = kcc.update;
	console.log(kcc, origUpdate);
	kcc.update = createProxy(origUpdate, {
		apply(target, thisArg, argArray: [dt: number]) {
			const [dt] = argArray;
			const data = {
				dt,
				simTime: thisArg._simTime,
				y: thisArg._velY,
				ground: thisArg._grounded
			};
			Bus.emit("rivalsMove", data);
			thisArg._velY = data.y;
			return Reflect.apply(target, thisArg, [data.dt]);
		},
	});
});
