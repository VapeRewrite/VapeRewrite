/**
 * Wraps the game's state snapshot builder and emits a `snapshot` event so
 * modules can rewrite the local player's outbound state without touching the
 * live player object.
 */
import { createProxy } from "@vape-rewrite/core";

import Bus from "@/Bus";
import { findStateSnapshotFunction } from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;

let hookedName: string | undefined;
let wrapped: any;

export function ensureSnapshotHook(): void {
	const snapshot = findStateSnapshotFunction();
	if (!snapshot) return;
	const orig = w[snapshot.name];
	if (typeof orig !== "function") return;
	// If the game (or another script) replaced the function, wrap it again.
	if (hookedName === snapshot.name && wrapped === orig) return;
	const fresh = createProxy(orig, {
		apply(target, thisArg, argArray: any[]) {
			const result = Reflect.apply(target, thisArg, argArray);
			try {
				Bus.emit("snapshot", { ent: argArray[0], snapshot: result });
			} catch {}
			return result;
		},
	});
	wrapped = fresh;
	hookedName = snapshot.name;
	w[snapshot.name] = fresh;
}

ready.then(ensureSnapshotHook);
