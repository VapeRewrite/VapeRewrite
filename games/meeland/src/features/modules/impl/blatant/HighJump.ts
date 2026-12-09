import { CancelableWrapper, Category, SimpleVec3, type ArrayVec3 } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, ReportData } from "@/events";

type ServerMove = [x: number, y: number, z: number, yaw: number, kind: number, syncId: number];
export class HighJump extends Mod {
	public name = "HighJump";
	public category = Category.BLATANT;

	#bypassTick = 0;
	// #a = [[0, [0, 0, 0]]];
	// #pos = [0, 0, 0];

	protected onDisable(): void {
		this.#bypassTick = 0;
	}

	// onServerMove(d: ServerMove) {
	// 	console.log("eee", d);
	// 	const setbackPos = new SimpleVec3(d[0], d[1], d[2]);
	// 	const associated = this.#a.findIndex(([value, pos]) => {
	// 		const itsPos = SimpleVec3.fromArray(pos as ArrayVec3);
	// 		return setbackPos.distanceTo(itsPos) < 2;
	// 	});
	// 	if (associated === -1) return;
	// 	console.log("FAIL value:", this.#a[associated][0], "last value:", this.#a[associated - 1][0]);
	// }

	@Bus.Subscribe("move")
	private onTick(data: MoveData): void {
		// technically still flags,
		// but their setback handling is garbage and has a race condition,
		// so it does still let you go up.
		const GOD_BYPASS_VALUES = [0.3832678788639705, 0.9752983483003508, 0.11102767085839038];
		const v = GOD_BYPASS_VALUES[this.#bypassTick++ % GOD_BYPASS_VALUES.length];
		// this.#a.push([v, this.#pos]);
		data.dy = v;
	}

	// @Bus.Subscribe("report")
	// private onReport({ data }: CancelableWrapper<ReportData>) {
	// 	// if (!this.#bypass) return;
	// 	// if (this.#ground) return void (this.#bypassTick = 0); // SON
	// 	// if (this.#bypassTick % 2 === 0) {
	// 	// 	data.y -= 0.08;
	// 	// }
	// 	// this.#bypassTick++;
	// 	// this.#pos = [data.x, data.y, data.z];
	// }

	getTag(): string {
		return "Normal";
	}
}
export default new HighJump
