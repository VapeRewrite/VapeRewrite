import { createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";
import { playcanvasReady } from "@/utils/refs/playcanvas";

let origInit: () => void;

playcanvasReady.then(app => {
	const { playerController } = app.scripts._scripts;
	origInit = playerController.prototype.initialize;
	playerController.prototype.initialize = createProxy(origInit, {
		apply(target, thisArg, argArray: []) {
			return Reflect.apply(target, thisArg, argArray);
		},
	});
});
