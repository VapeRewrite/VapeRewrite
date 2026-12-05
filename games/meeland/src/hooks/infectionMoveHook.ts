import { createProxy, expose } from "@vape-rewrite/core";
import { playcanvasReady } from "@/utils/refs/playcanvas";

let origUpdate: (dt: number) => void;

export let pc;

playcanvasReady.then(app => {
	const { playerController } = app.scripts._scripts;
	origUpdate = playerController.prototype.update;
	playerController.prototype.update = createProxy(origUpdate, {
		apply(target, thisArg, argArray: [dt: number]) {
			const r = Reflect.apply(target, thisArg, argArray);
			pc = thisArg;
			expose("playerController", () => pc);
			playerController.prototype.update = origUpdate;
			return r;
		},
	});
});
