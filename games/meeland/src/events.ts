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
	/** `this.pos.x` */
	x: number,
	/** `this.pos.y` */
	y: number,
	/** `this.pos.z` */
	z: number,
	/**
	* the character's facing (the others see it turned that way; first person: the look)
	* `this.bodyYaw * DEG`
	*/
	w: number,
	/** `Math.round(this.simTime * 1000) / 1000` */
	s: number,
	/** `this.netSync` */
	f: number,
	/** `Math.round(this.pitch * 10) / 10` */
	a: number,
	/**
	 * bitflags for sneaking, sprinting, and flying.
	 * `(this.sneaking ? 1 : 0) | (this.sprinting ? 2 : 0) | (this.flying ? 4 : 0) | (this.seat ? 8 : 0)`
	 */
	k: number,
	/** selected item slot (or `0`): `this.room.inv?.sel ?? 0` */
	e: number,
	/**
	* the version of 'bp' a client announces in its reports ('p' v)
	* this is `POS_V`, which is currently `1`
	*/
	v: number
};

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
