import Bus from "@/Bus";
import { createProxy } from "@vape-rewrite/core";

let origUpdate;

Bus.once("blocksRoom", room => {
	const { interact } = room;
	const proto = Object.getPrototypeOf(interact);
	origUpdate = proto.update;
	proto.update = createProxy(origUpdate, {
		apply(target, thisArg, argArray: [dt: number]) {
			Bus.emit("interactUpdate", argArray[0]);
			const r = Reflect.apply(target, thisArg, argArray);
			Bus.emit("postInteractUpdate", argArray[0]);
			return r;
		},
	})
});
