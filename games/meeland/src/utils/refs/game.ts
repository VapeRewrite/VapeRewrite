import { blocksRoom } from "@/hooks/blocksRoomHook";
import { expose } from "@vape-rewrite/core";

const game = {
	/** NOTE: this changes whenever joining/rejoining/etc. */
	get blocksRoom() {
		return blocksRoom; // TODO
	},
	get player() {
		return unsafeWindow.GameGlobals.playerEntity; // SON
	},
	get interact() {
		return blocksRoom.interact;
	},
	get controller() {
		return blocksRoom.controller;
	}
};

expose("gameRefs", () => game);

export default game;
