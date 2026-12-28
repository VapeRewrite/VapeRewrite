export interface MoveData {
	ent: any;
	dt: number;
}

export interface TickData {
	dt: number;
	now: number;
}

type ClientEvents = {
	preMove: MoveData;
	postMove: MoveData;
	tick: TickData;
};

export default ClientEvents;
