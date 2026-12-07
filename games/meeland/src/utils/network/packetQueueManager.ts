// TODO: support queueing S2C packets?

import { Priority, type CancelableWrapper, type SimpleVec3 } from "@vape-rewrite/core";
import type { Material, Mesh } from "three";

import Bus from "@/Bus";
import Rotation, { type IRotation } from "../aiming/rotation";
import THREE from "../refs/three";
import { sendSilently } from "../sendPacket";

export class PacketRecord<T> {
	constructor(
		public packet: T,
		public time: number,
	) {}
}

export enum Action {
	FLUSH,
	PASS,
	QUEUE,
}

export class PacketOutcome<P> {
	constructor(
		public packet: Packet<P>,
		public action: Action,
	) {}
}

enum PreAction {
	PASS,
	FLUSH,
	GO,
}

export interface Packet<T> {
	id: string;
	data: T;
}

export default new (class PacketQueueManager {
	private packetQueue: PacketRecord<Packet<unknown>>[] = [];
	#posBox?: Mesh;

	get serverPos(): SimpleVec3 | undefined {
		return undefined; // TODO
	}

	// get serverRot(): Rotation | undefined {
	// 	return Rotation.fromPacket(
	// 		this.packetQueue.find(Rotation.hasRotation)?.packet as IRotation | undefined,
	// 	);
	// }

	constructor() {
		Bus.registerSubscriber(this);
	}

	get lagging() {
		return this.packetQueue.length > 0;
	}

	/**
	 * @returns `Date.now() - this.packetQueue[0].time`, or `0` if `this.lagging` is false.
	 */
	laggingFor(filter?: (pkt: PacketRecord<Packet<unknown>>) => boolean): number {
		if (!this.lagging) return 0;
		const item =
			filter !== undefined ? this.packetQueue.find((a) => filter(a)) : this.packetQueue[0];
		if (item === undefined) return 0;
		return Date.now() - item.time;
	}

	/** this doesn't remove the packet from the packet queue since I'm lazy, you do that yourself. this just sends the packet. */
	private flushPacket<T extends Packet<X>, X>(record: PacketRecord<T>) {
		// TODO: only handling C2S packets
		sendSilently(record.packet.id, record.packet.data);
	}

	flush(when?: (p: PacketRecord<AnyPacket>) => boolean) {
		this.packetQueue = this.packetQueue.filter((p) => {
			const result = when?.(p) ?? true;

			if (result) this.flushPacket(p);

			return !result;
		});
	}

	#preProcessing<X>(pkt: Packet<X>): PreAction {
		// if (isC2S("SPacketMessage", pkt)) return PreAction.PASS;
		// if (isC2S("SPacketRespawn", pkt)) return PreAction.FLUSH;
		return PreAction.GO;
	}

	@Bus.Subscribe("sendPacket", Priority.FINAL_DECISION)
	private onPacket<X>(e: CancelableWrapper<Packet<X>>) {
		if (e.canceled) return;
		switch (this.#preProcessing(e.data)) {
			case PreAction.PASS:
				return;
			case PreAction.FLUSH:
				// this.packetQueue.push(new PacketRecord(e.data, Date.now()));
				// e.cancel(); // what was I thinking while doing this :sob:
				this.flush();
				return;
			case PreAction.GO:
				break;
		}

		const outcome = new PacketOutcome(e.data, Action.FLUSH);

		Bus.emit("queueC2SPacket", outcome);

		if (outcome.action === Action.FLUSH) this.flush();

		if (outcome.action === Action.QUEUE) {
			this.packetQueue.push(new PacketRecord(outcome.packet, Date.now()));
			e.cancel();
		}
	}

	#hidePosBox() {
		if (!this.#posBox?.visible) return;
		this.#posBox.visible = false;
	}

	#updatePosBox() {
		if (!this.lagging) return;
		if (!this.serverPos) return;
		if (!this.#posBox) {
			this.#initPosBox();
		}
		this.#posBox.visible = true;
		this.#posBox.position.set(this.serverPos.x, this.serverPos.y + 1, this.serverPos.z);
	}

	#initPosBox() {
		const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, Miniblox.player.height, 1));
		this.#posBox = mesh;
		const mtr = mesh.material as Material;
		mtr.depthTest = false;
		mtr.transparent = true;
		mtr.opacity = 0.5;
		mesh.renderOrder = 6;
		mesh.visible = true;
		// Miniblox.game.gameScene.ambientMeshes.add(
		// 	mesh as unknown as Parameters<typeof Miniblox.game.gameScene.ambientMeshes.add>[0],
		// );
		return mesh;
	}

	@Subscribe("gameTick")
	private onRender() {
		if (!this.lagging) {
			this.#hidePosBox();
			return;
		}
		const sPos = this.serverPos;
		if (!sPos) {
			this.#hidePosBox();
			return;
		}
		if (!this.#posBox) this.#initPosBox();
		this.#updatePosBox();
	}
})();
