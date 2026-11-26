/**
 * AutoWin module that supports CTF.
 * @module
 */
import type { GameMode } from "./api/mode";
import type { GameModeID } from "./api/modeID";

import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import { showNotification } from "@vape-rewrite/ui-api";

import Bus from "@/Bus";
import gameRefs from "@/utils/refs/game";

import { createGameMode } from "./api/createGameMode";
import Movement from "./api/movement";

export class AutoWin extends Mod {
	name = "AutoWin";
	category = Category.UTILITY;

	/** Maximum distance allowed for a flag action. */
	#maxDistanceSetting = this.createSliderSetting("MaxDistance", 1.5, 1.5, 2.5, 0.01);

	/** Maximum distance between consecutive movement points. */
	#speedSetting = this.createSliderSetting("Speed", 5, 2, 15, 0.1);

	get #maxDistance() {
		return this.#maxDistanceSetting.value();
	}

	get #speed() {
		return this.#speedSetting.value();
	}

	#movement = new Movement(() => this.#speed);

	#notify(message: string, type: "info" | "warning" | "alert" = "info") {
		showNotification("AutoWin", message, type, 500);
	}

	#mode?: GameMode;

	@Bus.Subscribe("playerTick")
	private onTick() {
		const { onlineInstance } = gameRefs;

		if (!onlineInstance?.gameStarted || onlineInstance.gameEnded) return;

		this.#mode?.tick();
	}

	@Bus.Subscribe("preStepVelocity")
	private onStepVelocity() {
		const player = gameRefs.player;
		if (!player) return;

		if (this.#movement.tick()) {
			player.rigidBody.noclip = true;
		}
	}

	#reset() {
		this.#mode = undefined;
		this.#mode?.disable();
		this.#movement.clear();

		if (gameRefs.player) gameRefs.player.rigidBody.noclip = false;
	}

	#setGamemode(gm: GameModeID) {
		const ctx = this;
		this.#reset();
		this.#mode = createGameMode(gm, {
			get maxDistance() {
				return ctx.#maxDistance;
			},
			movement: this.#movement,
			notify: this.#notify,
		});
	}

	@Bus.Subscribe("connect")
	private onConnect(gm: GameModeID) {
		this.#setGamemode(gm);
	}

	@Bus.Subscribe("postStepVelocity")
	private afterStepVelocity() {
		const { player } = gameRefs;
		if (!player) return;
		const now = performance.now();
		const diff = now - this.#movement.lastMove;
		if (!this.#movement.moving && diff > 9) {
			player.rigidBody.noclip = false;
		}
	}

	protected onEnable(): void {
		const { onlineInstance: instance } = gameRefs;
		if (instance && !this.#mode) {
			const gm = instance.activeGamemode;
			this.#setGamemode(gm);
		}
		this.#mode?.enable();
	}

	protected onDisable() {
		this.#reset();
	}
}

const INSTANCE = new AutoWin();
export default INSTANCE;
