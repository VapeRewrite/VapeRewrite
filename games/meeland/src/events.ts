// import { Cancelable } from "@vape-rewrite/core";

import type { CancelableWrapper } from "@vape-rewrite/core";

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

export interface ReportData {
	x: number,
	y: number,
	z: number,
	/** direction */
	w: number,
	/**
	* anticheat: simulation clock (the function itself converts to seconds & rounds the number, this is in raw ms)
	* and the last server move applied (server/src/anticheat/MovementGuard.ts)
	* `PlayerController.kcc._simTime`
	*/
	s: number,
	/** `PlayerController.netSync` */
	f: number,
	/** a mode with slides: the flag for the others' clients */
	k?: 1 | 0
}

type ClientEvents = {
	// gameTick: void;
	// playerTick: Cancelable;
	move: MoveData;
	blocksRoom: any;
	/** the number is `dt` */
	interactUpdate: number;
	report: CancelableWrapper<ReportData>;
};

export default ClientEvents;
