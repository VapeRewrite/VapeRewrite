// import { Cancelable } from "@vape-rewrite/core";

export interface MoveData {
	dx: number;
	dy: number;
	dz: number;
	ground: boolean;
	sneak: boolean;
	step: number;
	hitX: boolean;
	hitY: boolean;
	hitZ: boolean;
	ceiling: boolean;
}

type ClientEvents = {
	// gameTick: void;
	// playerTick: Cancelable;
	move: MoveData;
	blocksRoom: any;
	/** the number is `dt` */
	interactUpdate: number;
};

export default ClientEvents;
