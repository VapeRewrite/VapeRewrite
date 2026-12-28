export interface MoveData {
	ent: any;
	dt: number;
}

export interface TickData {
	dt: number;
	now: number;
}

export interface SnapshotData {
	ent: any;
	snapshot: any;
}

type ClientEvents = {
	preMove: MoveData;
	postMove: MoveData;
	tick: TickData;
	snapshot: SnapshotData;
};

export default ClientEvents;
