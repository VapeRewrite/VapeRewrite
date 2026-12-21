import { CancelableWrapper, Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import isKeyDown from "@/utils/input/key";
import type { MoveData, ReportData, RivalsMoveData, RivalsReportData } from "@/events";


export default class Fly extends Mod {
	public name = "Fly";
	public category = Category.BLATANT;

	#ground = false;
	#bypassTick = 0;

	readonly #speedSetting = this.createSliderSetting("Speed", 1.86, 0.1, 3, 0.01);
	readonly #verticalSpeedSetting = this.createSliderSetting("VerticalSpeed", 10, 0.1, 100, 0.1);
	readonly #bypassSetting = this.createToggleSetting("Bypass", true);

	get #speed() {
		return this.#speedSetting.value();
	}

	get #verticalSpeed() {
		return this.#verticalSpeedSetting.value();
	}

	get #bypass() {
		return this.#bypassSetting.value();
	}

	protected onDisable(): void {
		this.#ground = false;
		this.#bypassTick = 0;
	}

	@Bus.Subscribe("move")
	private onTick(data: MoveData): void {
		this.#ground = data.ground;
		if (data.ground) this.#bypassTick = 0;
		const vSpeed = this.#verticalSpeed;
		let yVelocity = 0;
		const [up, down] = [isKeyDown("Space"), isKeyDown("LeftShift")];
		if (up && !down) {
			yVelocity = vSpeed;
		} else if (down && !up) {
			yVelocity = -vSpeed;
		}
		if (!data.ground && this.#bypassTick >= 8) {
			data.dx = 0;
			data.dy = -0.03;
			data.dz = 0;
			this.#bypassTick = 0;
			return;
		}
		const speed = this.#speed;
		// if (!data.ground) {
		// 	data.dx *= speed;
		// 	data.dz *= speed;
		// }
		data.dy = yVelocity;
	}

	@Bus.Subscribe("rivalsMove")
	private onMove(data: RivalsMoveData) {
		this.#ground = data.ground;
		if (data.ground) this.#bypassTick = 0;
		const vSpeed = this.#verticalSpeed;
		let yVelocity = 0;
		const [up, down] = [isKeyDown("Space"), isKeyDown("LeftShift")];
		if (up && !down) {
			yVelocity = vSpeed;
		} else if (down && !up) {
			yVelocity = -vSpeed;
		}
		data.y = yVelocity;
		if (this.#bypass) data.simTime = NaN;
	}

	@Bus.Subscribe("rivalsReport")
	private onReport2({ data }: CancelableWrapper<RivalsReportData>) {
		if (this.#bypass) data.s = NaN;
		if (this.#ground) return void (this.#bypassTick = 0); // SON
		if (this.#bypassTick % 2 === 0) {
			data.y -= 0.08;
		}
		this.#bypassTick++;
	}

	@Bus.Subscribe("report")
	private onReport({ data }: CancelableWrapper<ReportData>) {
		if (!this.#bypass) return;
		if (this.#ground) return void (this.#bypassTick = 0); // SON
		if (this.#bypassTick % 2 === 0) {
			data.y += 0.05026616959640412;
		}
		this.#bypassTick++;
	}

	getTag(): string {
		return `Normal ${this.#speed.toFixed(2)}`;
	}
}
