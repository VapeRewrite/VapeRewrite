import type Movement from "../api/movement";
import type { ServerMove } from "@/events";
import type { Vector3 } from "three";

import { CancelableWrapper } from "@vape-rewrite/core";

import Bus from "@/Bus";
import gameRefs from "@/utils/refs/game";
import THREE from "@/utils/refs/three";

import { GameMode } from "../api/mode";
import GodMode from "../../godmode/Godmode";

enum State {
	Idle,
	MovingToHill,
	HoldingHill,
}

interface KOTHOptions {
	movement: Movement;
	get maxDistance(): number;
	notify: (message: string, type?: "info" | "warning" | "alert") => void;
}

export default class KOTH extends GameMode {
	readonly name = "KOTH";

	#state = State.Idle;

	constructor(private readonly options: KOTHOptions) {
		super();
	}

	get #movement() {
		return this.options.movement;
	}

	get #maxDistance() {
		return this.options.maxDistance;
	}

	#notify(message: string, type: "info" | "warning" | "alert" = "info") {
		this.options.notify(message, type);
	}

	protected onEnable() {
		GodMode.enabled = true;
		this.#reset();
	}

	protected onDisable() {
		GodMode.enabled = false;
		this.#reset();
	}

	#reset() {
		this.#state = State.Idle;
		this.#movement.clear();

		if (gameRefs.player) gameRefs.player.rigidBody.noclip = false;
	}

	getMovementDestination(): Vector3 | null {
		const { onlineInstance } = gameRefs;

		if (!onlineInstance) return null;

		switch (this.#state) {
			case State.MovingToHill:
			case State.HoldingHill:
				return onlineInstance.kingOfTheHillPosition;

			default:
				return null;
		}
	}

	readonly #CAPTURE_RADIUS = 2;

	#moveToHill() {
		const { player, onlineInstance } = gameRefs;

		if (!player || !onlineInstance) return;

		const destination = onlineInstance.kingOfTheHillPosition;

		if (player.pos.distanceTo(destination) <= this.#CAPTURE_RADIUS) {
			this.#state = State.HoldingHill;
			this.#movement.clear();
			return;
		}

		this.#state = State.MovingToHill;
		this.#movement.moveTo(destination);
	}

	@Bus.Subscribe("serverMove")
	private onServerMove({ data }: CancelableWrapper<ServerMove>) {
		if (!data.player.hasOwnership || !data.setback) return;

		if (!this.getMovementDestination()) return;

		this.#notify("Setback detected; recalculating path.", "warning");

		this.#movement.recalculate(new THREE.Vec3(...data.pos));
	}

	tick() {
		const { player, onlineInstance } = gameRefs;

		if (!player || !onlineInstance || !onlineInstance.gameStarted || onlineInstance.gameEnded)
			return;

		if (this.#movement.hasPath) return;

		switch (this.#state) {
			case State.Idle:
			case State.MovingToHill:
				this.#moveToHill();
				break;

			case State.HoldingHill:
				if (player.pos.distanceTo(onlineInstance.kingOfTheHillPosition) > this.#CAPTURE_RADIUS) {
					this.#moveToHill();
				}
				break;
		}
	}
}
