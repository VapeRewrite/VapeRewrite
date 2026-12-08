import Bus from "@/Bus";
import type { Packet } from "@/utils/network/packetQueueManager";
import playcanvasRefs, { playcanvasReady } from "@/utils/refs/playcanvas";
import { CancelableWrapper, createProxy } from "@vape-rewrite/core";

let proto;
export let origSend: (id: string|number, data: unknown) => void;

export function hook() {
	const app = playcanvasRefs.application;
	proto = app.scripts._scripts.networkManager.prototype;
	origSend = proto.send;
	proto.send = createProxy(origSend, {
		apply(target, thisArg, argArray: Parameters<typeof origSend>) {
			const cw = new CancelableWrapper<Packet<unknown>>({
				id: argArray[0],
				data: argArray[1]
			});
			Bus.emit("sendPacket", cw);
			if (!cw.canceled)
				return Reflect.apply(target, thisArg, argArray);
		}
	}, ["bind", "call"]);
}

export const ready = playcanvasReady.then(hook);
