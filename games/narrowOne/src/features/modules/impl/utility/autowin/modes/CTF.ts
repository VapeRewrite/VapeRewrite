import type Movement from "../api/movement";
import type { FlagChange, ServerMove, SpawnData } from "@/events";
import type { Flag, Player } from "@wq2/narrow-one-types";
import type { Vector3 } from "three";

import { CancelableWrapper } from "@vape-rewrite/core";

import Bus from "@/Bus";
import { FlagChangeType } from "@/events";
import gameRefs from "@/utils/refs/game";
import THREE from "@/utils/refs/three";

import { GameMode } from "../api/mode";

enum State {
	Idle,
	GrabbingEnemyFlag,
	ReturnToBase,
	WaitingForRespawn,
	ReturnedToBase,
	CapturingFlag,
}

interface CTFOptions {
	movement: Movement;
	get maxDistance(): number;
	notify: (message: string, type?: "info" | "warning" | "alert") => void;
}

export default class CTF extends GameMode {
	readonly name = "CTF";

	#state = State.Idle;
	#targetFlag: Flag | null = null;

	#grabRequested = false;
	#captureRequested = false;
	#networkWarningShown = false;

	constructor(private readonly options: CTFOptions) {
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
			case State.GrabbingEnemyFlag:
				return flag.position;

			case State.CapturingFlag:
				return flag.defaultPosition;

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

	@Bus.Subscribe("receivedSpawn")
	private spawn(spawn: SpawnData) {
		if (this.#state !== State.WaitingForRespawn) return;

		if (!spawn.player.hasOwnership) return;

		this.#onRespawned();
	}

	#onRespawned() {
		this.#state = State.ReturnedToBase;
		this.#movement.clear();
	}

	@Bus.Subscribe("flagChange")
	private onFlagChange({ player, type }: FlagChange) {
		if (!player.hasOwnership) return;

		switch (type) {
			case FlagChangeType.GRAB:
				this.#state = State.ReturnToBase;
				this.#movement.clear();
				this.#grabRequested = false;
				return;

			case FlagChangeType.DROP:
				// Dropping the flag is part of dying/respawning. Don't reset to Idle
				// here, or we might start moving while still dead or miss the respawn.
				if (this.#state === State.WaitingForRespawn) return;
				this.#reset();
				return;

			case FlagChangeType.CAPTURE:
				this.#reset();
				return;

			case FlagChangeType.RETURN:
				return;
		}
	}

	@Bus.Subscribe("serverMove")
	private onServerMove({ data }: CancelableWrapper<ServerMove>) {
		if (!data.player.hasOwnership || !data.setback) return;

		if (!this.getMovementDestination()) return;

		this.#notify("Setback detected; recalculating path.", "warning");

		this.#recalculatePath(new THREE.Vec3(...data.pos));
	}

	#grabEnemyFlag() {
		const { player } = gameRefs;
		const flag = this.#targetFlag;

		if (!player) return;

		if (player.holdingFlag) {
			this.#state = State.ReturnToBase;
			return;
		}

		if (!flag || flag.holdingHandler || flag.currentHoldingPlayer) {
			this.#reset();
			return;
		}

		if (this.#grabRequested) return;

		if (player.pos.distanceTo(flag.position) > this.#maxDistance) {
			this.#moveTo(flag.position);
			return;
		}

		player.sendChangeFlag(flag.id, 0);

		this.#grabRequested = true;
		this.#state = State.ReturnToBase;

		this.#notify("Grabbing enemy flag.");
	}

	#returnToBase() {
		const { player, network } = gameRefs;

		if (!player) return;

		if (!player.holdingFlag) {
			// Flag was dropped/respawned between ticks; don't stay stuck in this state.
			if (!player.dead) this.#state = State.Idle;
			return;
		}

		if (!network) {
			if (!this.#networkWarningShown) {
				this.#notify("Missing network access; cannot request respawn.", "alert");
				this.#networkWarningShown = true;
			}

			return;
		}

		this.#state = State.WaitingForRespawn;

		player.sendPerformAction((player.constructor as unknown as typeof Player).PlayerAction.SPAWN);
		network.sendRequestRespawn(player.id);

		this.#movement.clear();
	}

	#prepareCapture() {
		const { player, onlineInstance: instance } = gameRefs;

		if (!player || !instance) return;

		const [myFlag] = instance.getMyFlags(player.teamId).toArray();

		if (!myFlag) return;

		if (!player.holdingFlag) {
			this.#reset();
			return;
		}

		this.#targetFlag = myFlag;
		this.#captureRequested = false;

		this.#moveTo(myFlag.defaultPosition);

		this.#state = State.CapturingFlag;
	}

	#captureFlag() {
		const { player } = gameRefs;

		if (!player) return;

		const flag = this.#targetFlag ?? player.holdingFlag;

		if (!flag) {
			this.#reset();
			return;
		}

		if (this.#captureRequested) return;

		if (player.pos.distanceTo(flag.defaultPosition) > this.#maxDistance) {
			this.#moveTo(flag.defaultPosition);
			return;
		}

		if (!player.holdingFlag) return this.#reset();

		player.sendChangeFlag(player.holdingFlag.id, 1);

		this.#captureRequested = true;
	}

	tick() {
		const { player, onlineInstance: instance } = gameRefs;

		if (!player || !instance || !instance.gameStarted || instance.gameEnded) return;

		// Never move the bot while it's dead; the respawn handler will pick up from there.
		if (player.dead) {
			this.#movement.clear();
			return;
		}

		if (this.#state === State.GrabbingEnemyFlag && this.#targetFlag?.currentHoldingPlayer) {
			this.#reset();
		}

		if (this.#movement.moving) return;

		console.info("state machine @", this.#state);
		switch (this.#state) {
			case State.Idle: {
				if (player.holdingFlag) {
					this.#state = State.ReturnToBase;
					return;
				}

				const target = this.#findTargetFlag();

				if (!target) return;

				this.#targetFlag = target;
				this.#grabRequested = false;

				this.#moveTo(target.position);

				this.#state = State.GrabbingEnemyFlag;
				break;
			}

			case State.GrabbingEnemyFlag:
				this.#grabEnemyFlag();
				break;

			case State.ReturnToBase:
				this.#returnToBase();
				break;

			case State.WaitingForRespawn:
				// The receivedSpawn event may have fired before we entered this state
				// (or been missed), so also check whether we're already respawned.
				if (!player.holdingFlag) {
					this.#onRespawned();
				}
				break;

			case State.ReturnedToBase:
				this.#prepareCapture();
				break;

			case State.CapturingFlag:
				this.#captureFlag();
				break;
		}
	}
}
