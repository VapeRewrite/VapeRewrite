/**
 * Wraps the game's state snapshot builder so modules can rewrite the local
 * player's outbound state without touching the live player object.
 */
import { createProxy } from "@vape-rewrite/core";

import { findStateSnapshotFunction } from "@/utils/discover";
import { ready } from "./gameHook";

const w = (unsafeWindow ?? window) as any;

export type StateSpoofer = (ent: any, snapshot: any) => void;

let spoofer: StateSpoofer | undefined;
let hookedName: string | undefined;
let wrapped: any;

export function setStateSpoofer(fn: StateSpoofer | undefined): void {
	spoofer = fn;
}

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
				spoofer?.(argArray[0], result);
			} catch {}
			return result;
		},
	});
	wrapped = fresh;
	hookedName = snapshot.name;
	w[snapshot.name] = fresh;
}

ready.then(ensureSnapshotHook);
