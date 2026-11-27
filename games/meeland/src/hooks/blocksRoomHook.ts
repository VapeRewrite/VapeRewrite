import Bus from "@/Bus";
import { playcanvasReady } from "@/utils/refs/playcanvas";
import { createProxy } from "@vape-rewrite/core";

let blocksRoomProto, origSetup: (tex) => void;

export let blocksRoom;

function hook(app: any): Promise<void> {
	const { _scripts: {blocksRoom: brScript} } = app.scripts;
	blocksRoomProto = brScript.prototype;
	origSetup = blocksRoomProto.setup;
	return new Promise<void>(res => {
		blocksRoomProto.setup = createProxy(origSetup, {
			apply(target, thisArg, argArray) {
				const result = Reflect.apply(target, thisArg, argArray);
				Bus.emit("blocksRoom", thisArg);
				blocksRoom = thisArg;
				res();
				return result;
			}
		});
	});
}

export const ready = playcanvasReady.then(hook);
