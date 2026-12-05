/**
 * hooks the `report` function that replicates your position to everyone else.
 * this code feels like a war crime but its somewhat ok, trust!!!
 */

import { CancelableWrapper, createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";
import type { ReportData } from "@/events";

let controller, origReport: (now: number, force?: boolean) => void;

function reportHook(target, thisArg, argArray: [now: number, force?: boolean]) {
	function thingy(target, p: string | symbol, receiver) {
		const orig = Reflect.get(target, p, receiver);
		if (p === "fire") {
			const proxy = new Proxy(orig, {
				apply(t, ta, aa: [name: string, ...params: unknown[]]) {
					function call() {
						return Reflect.apply(t, ta, aa);
					}
					if (aa[0] !== "NetworkManager:Send" || aa[1] !== "p" || aa[2] == null || typeof aa[2] !== "object") {
						return call();
					}
					const cw = new CancelableWrapper<ReportData>(aa[2] as ReportData);
					if (cw.canceled) return;
					Bus.emit("report", cw);
					return call();
				},
				get(target, p, receiver) {
					const orig = Reflect.get(target, p, receiver);
					// WHY DOES THIS REQUIRE AN EXTRA EXCLUSION,
					// OTHERWISE IT RETURNS THE ORIGINAL FUNCTION????
					// HORRIBLE LANGUAGE.
					// THANKS FOR MAKING ME SPEND A FEW HOURS DEBUGGING IT TO FIGURE OUT WHY IT WAS RETURNING THE ORIGINAL FUNCTION???????
					// WHY DOES IT RETURN THE ORIGINAL FUNCTION INSTEAD OF THROWING AN ERROR????????????
					// JAVASCRIPT IS A FICTIONAL LANGUAGE.
					// I HATE THIS AND WOULD NEVER USE THIS IF IT WAS EASY TO MAKE A WEB CHEAT IN WASM
					return typeof orig === "function"
						&& p !== "prototype" && p !== "bind" ? orig.bind(target) : orig;
				},
			});
			return proxy;
		}
		return orig;
	}
	return Reflect.apply(target, createProxy(thisArg, {
		get(target, p, receiver) {
			const orig = Reflect.get(target, p, receiver);
			if (p === "app") {
				return createProxy(orig, {
					get: thingy
				});
			}
			return orig;
		}
	}), argArray);
}

Bus.on("blocksRoom", blocksRoom => {
	controller = blocksRoom.controller;
	origReport = controller.report;
	controller.report = createProxy(origReport, {
		apply: reportHook,
	});
});
