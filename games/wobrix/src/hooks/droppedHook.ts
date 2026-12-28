import { createProxy } from "@vape-rewrite/core";

import {
	captureRuntimeDrop,
	findDropTickFunction,
} from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;
let hookedName: string | undefined;

ready.then(() => {
	const dropTick = findDropTickFunction();
	if (!dropTick || hookedName) return;
	const orig = w[dropTick.name];
	if (typeof orig !== "function") return;
	w[dropTick.name] = createProxy(orig, {
		apply(target, thisArg, argArray: any[]) {
			captureRuntimeDrop(argArray[0]);
			return Reflect.apply(target, thisArg, argArray);
		},
	});
	hookedName = dropTick.name;
});
