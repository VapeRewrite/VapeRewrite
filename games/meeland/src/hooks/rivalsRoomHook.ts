import Bus from "@/Bus";
import { onModeLoad } from "@/utils/events/startEvents";
import playcanvasRefs from "@/utils/refs/playcanvas";
import { createProxy } from "@vape-rewrite/core";

let rivalsRoomProto, origSetup: (tex) => void;

export let rivalsRoom;

// if I ever want to add injection support: app.root.findScript("rivalsRoom")
function hook(): Promise<void> {
	const {application: app} = playcanvasRefs;
	const { _scripts: {rivalsRoom: rrScript} } = app.scripts;
	rivalsRoomProto = rrScript.prototype;
	console.log(rivalsRoomProto);
	origSetup = rivalsRoomProto.initialize;
	return new Promise<void>(res => {
		rivalsRoomProto.initialize = createProxy(origSetup, {
			apply(target, thisArg, argArray) {
				const result = Reflect.apply(target, thisArg, argArray);
				Bus.emit("rivalsRoom", thisArg);
				rivalsRoom = thisArg;
				res();
				return result;
			}
		});
	});
}

export const ready = onModeLoad("Rivals").then(hook);
