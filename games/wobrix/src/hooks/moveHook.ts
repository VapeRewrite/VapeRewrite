/**
 * Hooks the local player's movement/weapon step. The function is found by its
 * code pattern (not by its minified name) because it reads movement fields
 * such as `.slideCd`, `.diveCd` and `.sprintW`.
 */
import { createProxy } from "@vape-rewrite/core";

import Bus from "@/Bus";
import {
	captureRuntimeEntity,
	findEntityTickFunction,
	findMovementFunction,
} from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;
let hookedName: string | undefined;
let hookedEntityTickName: string | undefined;
let localEntity: any;

export function getLocalEntity(): any {
	return localEntity;
}

ready.then(() => {
	const movement = findMovementFunction();
	if (movement && !hookedName) {
		const orig = w[movement.name];
		if (typeof orig === "function") {
			w[movement.name] = createProxy(orig, {
				apply(target, thisArg, argArray: any[]) {
					const ent = argArray[0];
					const dt = argArray[1];
					captureRuntimeEntity(ent);
					if (ent?.isPlayer) {
						localEntity = ent;
						Bus.emit("preMove", { ent, dt });
					}
					const result = Reflect.apply(target, thisArg, argArray);
					if (ent?.isPlayer) Bus.emit("postMove", { ent, dt });
					return result;
				},
			});
			hookedName = movement.name;
		}
	}

	// The entity tick runs for every non-player entity (including remote ones),
	// which gives us the full cast even when the canonical entity array is a
	// lexical global we can't read under CSP.
	const entityTick = findEntityTickFunction();
	if (entityTick && !hookedEntityTickName) {
		const origTick = w[entityTick.name];
		if (typeof origTick === "function") {
			w[entityTick.name] = createProxy(origTick, {
				apply(target, thisArg, argArray: any[]) {
					captureRuntimeEntity(argArray[0]);
					return Reflect.apply(target, thisArg, argArray);
				},
			});
			hookedEntityTickName = entityTick.name;
		}
	}
});
