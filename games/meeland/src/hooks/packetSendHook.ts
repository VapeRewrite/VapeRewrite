import playcanvasRefs, { playcanvasReady } from "@/utils/refs/playcanvas";
import { createProxy } from "@vape-rewrite/core";

let proto, origSend: (id: string, data: unknown) => void;

export function hook() {
	const app = playcanvasRefs.application;
	proto = app.scripts._scripts.networkManager.prototype;
	origSend = proto.send;
	proto.send = createProxy(origSend, {
		apply(target, thisArg, argArray) {
			return Reflect.apply(target, thisArg, argArray);
		}
	}, ["bind", "call"]);
}

export const ready = playcanvasReady.then(hook);
