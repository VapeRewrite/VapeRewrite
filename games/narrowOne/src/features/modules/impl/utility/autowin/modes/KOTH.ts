import type Movement from "../api/movement";
import type { ServerMove } from "@/events";
import type { Flag } from "@wq2/narrow-one-types";
import type { Vector3 } from "three";

import { CancelableWrapper } from "@vape-rewrite/core";

import Bus from "@/Bus";
import gameRefs from "@/utils/refs/game";
import THREE from "@/utils/refs/three";

import { GameMode } from "../api/mode";

enum State {
	Idle,
}

interface KOTHOptions {
	movement: Movement;
	get maxDistance(): number;
	notify: (message: string, type?: "info" | "warning" | "alert") => void;
}

export default class KOTH extends GameMode {
	readonly name = "KOTH";

	#state = State.Idle;
	#targetFlag: Flag | null = null;

	#grabRequested = false;
	#captureRequested = false;
	#networkWarningShown = false;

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

	onEnable() {
		this.#reset();
	}

	onDisable() {
		this.#reset();
	}

	#reset() {
		this.#state = State.Idle;
		this.#targetFlag = null;

		this.#grabRequested = false;
		this.#captureRequested = false;
		this.#networkWarningShown = false;

		this.#movement.clear();

		if (gameRefs.player) gameRefs.player.rigidBody.noclip = false;
	}

	getMovementDestination(): Vector3 | null {
		const flag = this.#targetFlag;

		if (!flag) return null;

		switch (this.#state) {
			default:
				return null;
		}
	}

	#findTargetFlag(): Flag | null {
		const { player, onlineInstance: instance } = gameRefs;

		if (!player || !instance || player.holdingFlag) return null;

		for (const flag of instance.getEnemyFlags(player.teamId)) {
			if (flag.currentHoldingPlayer || flag.holdingHandler) continue;

			return flag;
		}

		return null;
	}

	#moveTo(destination: Vector3, from?: Vector3) {
		this.#movement.moveTo(destination, from);
	}

	#recalculatePath(position: Vector3) {
		const destination = this.getMovementDestination();

		if (!destination) {
			this.#movement.clear();
			return;
		}

		this.#movement.recalculate(position);
	}

	@Bus.Subscribe("serverMove")
	private onServerMove({ data }: CancelableWrapper<ServerMove>) {
		if (!data.player.hasOwnership || !data.setback) return;

		if (!this.getMovementDestination()) return;

		this.#notify("Setback detected; recalculating path.", "warning");

		this.#recalculatePath(new THREE.Vec3(...data.pos));
	}

	tick() {
		const { player, onlineInstance: instance } = gameRefs;

		if (!player || !instance || !instance.gameStarted || instance.gameEnded) return;

		// if (this.#state === State.GrabbingEnemyFlag && this.#targetFlag?.currentHoldingPlayer) {
		// 	this.#reset();
		// }

		if (this.#movement.moving) return;

		console.info("state machine @", this.#state);
		switch (this.#state) {
			case State.Idle: {
				// if (player.holdingFlag) {
				// 	// this.#state = State.ReturnToBase;
				// 	return;
				// }

				const target = this.#findTargetFlag();

				if (!target) return;

				this.#targetFlag = target;
				this.#grabRequested = false;

				this.#moveTo(target.position);

				// this.#state = State.GrabbingEnemyFlag;
				break;
			}

			// case State.GrabbingEnemyFlag:
			// 	this.#grabEnemyFlag();
			// 	break;

			// case State.ReturnToBase:
			// 	this.#returnToBase();
			// 	break;

			// case State.WaitingForRespawn:
			// 	break;

			// case State.ReturnedToBase:
			// 	this.#prepareCapture();
			// 	break;

			// case State.CapturingFlag:
			// 	this.#captureFlag();
			// 	break;
		}
	}
}
