import Bus from "@/Bus";
import gameRefs, { anyReady } from "@/utils/refs/game";
import { createProxy } from "@vape-rewrite/core";
import type { OnlineGame } from "@wq2/narrow-one-types";

let proto: OnlineGame, origSetActiveGamemode: OnlineGame["setActiveGamemode"];

export default function hook() {
    const {onlineInstance} = gameRefs;
    if (!onlineInstance) return;
    proto = Object.getPrototypeOf(onlineInstance);
	origSetActiveGamemode = proto.setActiveGamemode;
	Bus.emit("connect", onlineInstance.activeGamemode);
    proto.setActiveGamemode = createProxy(origSetActiveGamemode, {
        apply(target, thisArg: OnlineGame, argArray: [gameMode: number]) {
            Bus.emit("connect", argArray[0]);
            return Reflect.apply(target, thisArg, argArray);
        },
    })
}

anyReady.then(hook);
