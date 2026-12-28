import { createProxy } from "@vape-rewrite/core";

import {
	captureRuntimeDrone,
	findDroneUpdateFunction,
} from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;
let hookedName: string | undefined;

ready.then(() => {
	const droneUpdate = findDroneUpdateFunction();
	if (!droneUpdate || hookedName) return;
	const orig = w[droneUpdate.name];
	if (typeof orig !== "function") return;
	w[droneUpdate.name] = createProxy(orig, {
		apply(target, thisArg, argArray: any[]) {
			captureRuntimeDrone(argArray[0]);
			return Reflect.apply(target, thisArg, argArray);
		},
	});
	hookedName = droneUpdate.name;
});
