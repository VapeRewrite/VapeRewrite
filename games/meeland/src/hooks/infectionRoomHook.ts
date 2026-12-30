import Bus from "@/Bus";
import playcanvasRefs, { playcanvasReady } from "@/utils/refs/playcanvas";
import { createProxy } from "@vape-rewrite/core";

let roomProto, origInit: () => void;

export let infectionRoom;

// if I ever want to add injection support: app.root.findScript("InfectionRoom")
function hook(): Promise<void> {
	const {application: app} = playcanvasRefs;
	const { _scripts: {InfectionRoom: script} } = app.scripts;
	roomProto = script.prototype;
	origInit = roomProto.initialize;
	return new Promise<void>(res => {
		roomProto.initialize = createProxy(origInit, {
			apply(target, thisArg, argArray) {
				const result = Reflect.apply(target, thisArg, argArray);
				Bus.emit("infectionRoom", thisArg);
				infectionRoom = thisArg;
				res();
				return result;
			}
		});
	});
}

// interestingly enough, this seems to not be lazily loaded
export const ready = playcanvasReady.then(hook);
