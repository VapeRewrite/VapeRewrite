// import { Cancelable } from "@vape-rewrite/core";

import type { CancelableWrapper } from "@vape-rewrite/core";
import type { Packet, PacketOutcome } from "./utils/network/packetQueueManager";

export interface MoveData {
	o: {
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
	};
	dt: number;
	controller: any;
}

export interface RivalsMoveData {
	dt: number;
	simTime: number;
	y: number;
	ground: boolean;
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

export interface RivalsReportData {
	/** `this.pos.x` */
	x: number,
	/** `this.pos.y` */
	y: number,
	/** `this.pos.z` */
	z: number,
	/** `this.yaw * DEG` */
	w: number,
	/** `Math.round(this.kcc._simTime * 1000) / 1000` */
	s: number,
	/** `this.pc.netSync` */
	f: number,
	/** `Math.round(this.aimPitch() * 10) / 10` */
	a: number,
	/**
	* bitflags or whatever:
	* `(this.sliding ? 1 : 0) | (this.aiming ? 2 : 0) | (this.crouching ? 4 : 0)`
	*/
	k: number,
	/** held item: `this.slot` */
	e: number
}

type ClientEvents = {
	// gameTick: void;
	// playerTick: Cancelable;
	move: MoveData;
	rivalsMove: RivalsMoveData;
	blocksRoom: any;
	rivalsRoom: any;
	infectionRoom: any;
	/** the number is `dt` */
	interactUpdate: number;
	/** the number is `dt` */
	postInteractUpdate: number;
	report: CancelableWrapper<ReportData>;
	rivalsReport: CancelableWrapper<RivalsReportData>;
	sendPacket: CancelableWrapper<Packet<unknown>>;
	queueC2SPacket: PacketOutcome<unknown>;
};

export default ClientEvents;
