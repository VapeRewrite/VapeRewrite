import Bus from "@/Bus";
import { onModeLoad } from "@/utils/events/startEvents";
import playcanvasRefs, { playcanvasReady } from "@/utils/refs/playcanvas";
import { createProxy } from "@vape-rewrite/core";

let blocksRoomProto, origSetup: (tex) => void;

export let blocksRoom;

// if I ever want to add injection support: app.root.findScript("blocksRoom")
function hook(): Promise<void> {
	const {application: app} = playcanvasRefs;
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

export const ready = onModeLoad(
	"Survival",
	"Creative",
	"OneBlock",
	"BedWars"
).then(hook);
