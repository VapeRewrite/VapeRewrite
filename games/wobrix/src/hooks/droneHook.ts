import { createProxy } from "@vape-rewrite/core";

import {
	captureRuntimeDrone,
	findDroneDeployFunction,
	findDroneUpdateFunction,
} from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;
let hookedUpdate: string | undefined;

export type DroneDeployInterceptor = (owner: any) => boolean | undefined;
let deployInterceptor: DroneDeployInterceptor | undefined;

/** Intercept local FPV drone deployment. Return true to suppress native creation. */
export function setDroneDeployInterceptor(
	fn: DroneDeployInterceptor | undefined,
): void {
	deployInterceptor = fn;
}

function ensureDeployHook(): void {
	const deploy = findDroneDeployFunction();
	if (!deploy) return;
	const orig = w[deploy.name];
	if (typeof orig !== "function") return;
	if ((orig as any).__wobrixDroneDeployHook) return;
	const fresh = createProxy(orig, {
		apply(target, thisArg, argArray: any[]) {
			try {
				if (deployInterceptor?.(argArray[0]) === true) return true;
			} catch {}
			return Reflect.apply(target, thisArg, argArray);
		},
	});
	(fresh as any).__wobrixDroneDeployHook = true;
	w[deploy.name] = fresh;
}

ready.then(() => {
	ensureDeployHook();
	const droneUpdate = findDroneUpdateFunction();
	if (!droneUpdate || hookedUpdate) return;
	const orig = w[droneUpdate.name];
	if (typeof orig !== "function") return;
	w[droneUpdate.name] = createProxy(orig, {
		apply(target, thisArg, argArray: any[]) {
			captureRuntimeDrone(argArray[0]);
			return Reflect.apply(target, thisArg, argArray);
		},
	});
	hookedUpdate = droneUpdate.name;
});
