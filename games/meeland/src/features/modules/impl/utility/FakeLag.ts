import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import { SimpleVec3 } from "@vape-rewrite/core";
import { getRandomArbitrary } from "@vape-rewrite/core";

import Bus from "@/Bus";
import packetQueueManager, { Action, type Packet, type PacketOutcome } from "@/utils/network/packetQueueManager";
import findTargets from "@/utils/findTargets";
import game from "@/utils/refs/game";

type Target = any; // TODO

const ACTION_PACKETS: (string | number)[] = ["bk.hit", "bk.place"];

export default class FakeLag extends Mod {
	public name = "FakeLag";
	// you can config FakeLag to be legit-looking.
	public category = Category.UTILITY;
	#targetsInRange: Target[] = [];
	#enemyNearby = false;

	#rng = this.createSliderSetting("Range", 12, 1, 18, 0.1);
	#miD = this.createSliderSetting("MinDelayMS", 999, 0, 9e3, 1.5);
	#maD = this.createSliderSetting("MaxDelayMS", 999, 1, 9e3, 1.5);
	#fOA = this.createToggleSetting("FlushOnAction", true);

	get #range() {
		return this.#rng.value();
	}

	get #minDelay() {
		return this.#miD.value();
	}

	get #maxDelay() {
		return this.#maD.value();
	}

	get #flushOnAction() {
		return this.#fOA.value();
	}

	get #delay() {
		return getRandomArbitrary(this.#minDelay, this.#maxDelay);
	}

	protected onDisable(): void {
		this.#enemyNearby = false;
		this.#targetsInRange = [];
	}

	#flushPreconditions<X>(packet: Packet<X>): boolean {
		if (this.#flushOnAction) {
			return ACTION_PACKETS.includes(packet.id);
		}

		return false;
	}

	@Bus.Subscribe("interactUpdate")
	private onTick() {
		this.#targetsInRange = findTargets(this.#range);
		this.#enemyNearby = this.#targetsInRange.length !== 0;
	}

	@Bus.Subscribe("queueC2SPacket") // TODO
	private handleQueue<X>(outcome: PacketOutcome<X>) {
		if (!this.#enemyNearby) return;

		if (packetQueueManager.laggingFor() > this.#delay || this.#flushPreconditions(outcome.packet)) {
			outcome.action = Action.FLUSH;
			return;
		}

		const targets = this.#targetsInRange;

		// no opps
		if (targets.length === 0) return;

		const svPos = packetQueueManager.serverPos; // CAN BE UNDEFINED
		const playerPos = game.player.localPosition;
		const srvPos = svPos
			? SimpleVec3.fromFloatVec3(svPos)
			: SimpleVec3.fromFloatVec3(playerPos);

		const serverDistance = Math.min(...targets.map((e) => SimpleVec3.fromFloatVec3(e).distanceTo(srvPos)));

		const clientDistance = Math.min(...targets.map((e) => SimpleVec3.fromFloatVec3(e).distanceTo(playerPos)));

		if (serverDistance < clientDistance) {
			return;
		}

		outcome.action = Action.QUEUE;
	}
}
