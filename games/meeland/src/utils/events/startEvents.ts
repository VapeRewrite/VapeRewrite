import { createProxy } from "@vape-rewrite/core";
import { playcanvasReady } from "../refs/playcanvas";

const promises = new Map<string[], PromiseWithResolvers<void>>();

export function onModeLoad(...names: string[]) {
	if (!promises.has(names)) {
		promises.set(names, Promise.withResolvers<void>());
	}
	return promises.get(names)!.promise;
}

interface EventHandle { callback: Function, handler: unknown; name: string; scope: unknown; _once: boolean; _removed: boolean; get remove(): boolean; };

playcanvasReady.then(app => {
	const callbackMap = app._callbacks as Map<string, EventHandle[]>;
	const cbs = callbackMap.get("Loading:Start");
	const cb = cbs.find(x => {
		const { callback, handler, scope, _once: once, _removed: removed } = x;
		if (once || removed) return;
		if (scope !== app || handler !== app) return;
		if (callback.length !== 1) return;
		const code = callback.toString();
		//'param=>{t.rooms.includes(param)&&load().catch(()=>{})}'
		const a = code.includes(".rooms.includes(") && code.endsWith("().catch(()=>{})}");
		if (a) return true;
	});
	const origCb = cb.callback;
	let cbOnFinish: () => void | undefined;
	{
		const cbs = callbackMap.get("Loading:Hold") ?? (callbackMap.set("Loading:Hold", []).get("Loading:Hold"));
		function tryHook(cb: EventHandle) {
			cb.callback = createProxy(origCb, {
				apply(target, thisArg, argArray: []) {
					if (cbOnFinish) {
						cbOnFinish();
						cbOnFinish = undefined;
					}
					return Reflect.apply(target, thisArg, argArray);
				}
			}, ["call"]);
		}
		if (cbs.length === 0) {
			let intv: number;
			intv = setInterval(() => {
				if (cbs.length === 0) return;
				tryHook(cbs[0]);
				clearInterval(intv);
			}, 0.2e3);
		} else {
			tryHook(cbs[0]);
		}
	}
	cb.callback = createProxy(origCb, {
		apply(target, thisArg, argArray) {
			const res = Reflect.apply(target, thisArg, argArray);
			const [name] = argArray;
			const ls = promises.entries().find(([k]) => k.includes(name))?.[1];
			if (!ls) return Reflect.apply(target, thisArg, argArray);
			cbOnFinish = ls.resolve;
			return res;
		}
	}, ["call"]);
	console.log("hooked:", cb.callback);
});
