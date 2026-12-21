import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { ready, rivalsRoom } from "@/hooks/rivalsRoomHook";
import getBaseSpeed from "@/utils/movement/getBaseSpeed";
import getMovementDirection from "@/utils/movement/getMoveDirection";

let prevKCC, oldSpeed: number;

export default class Speed extends Mod {
	public name = "Speed";
	public category = Category.BLATANT;

	readonly #speedSetting = this.createSliderSetting("Speed", 10, 0.1, 100, 0.01);
	// readonly #jumpSetting = this.createToggleSetting("Jump");

	get #speed() {
		return this.#speedSetting.value();
	}

	// get #jump() {
	// 	return this.#jumpSetting.value();
	// }

	@Bus.Subscribe("move")
	private onMove({o: data, controller, dt}: MoveData) {
		const baseSpeed = getBaseSpeed(controller.sprinting, data.sneak, controller.flying, controller.swimming);
		const speed = baseSpeed + this.#speed;
		const dir = getMovementDirection().multiply(speed).multiply(dt);
		data.dx = dir.x;
		data.dz = dir.y;
	}

	// TODO: this is garbage and doesn't seem to work
	@Bus.Subscribe("rivalsRoom")
	private onRivalsRoom(room: any) {
		prevKCC = room.fps.kcc;
		oldSpeed = prevKCC.speed;
		prevKCC.speed *= this.#speed;
	}

	protected onEnable(): void {
		ready.then(() => {
			this.onRivalsRoom(rivalsRoom);
		})
	}

	protected onDisable(): void {
		if (prevKCC && !Number.isNaN(oldSpeed)) {
			prevKCC.speed = oldSpeed;
			prevKCC = undefined;
			oldSpeed = NaN;
		}
	}

	getTag(): string {
		return `Normal ${this.#speed.toFixed(2)}`;
	}
}
