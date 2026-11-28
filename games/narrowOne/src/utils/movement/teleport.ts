import Bus from "@/Bus";
import type { ServerMove } from "@/events";
import { SimpleVec3, type CancelableWrapper } from "@vape-rewrite/core";
import sendPosSilently from "./sendPos";
import game from "../refs/game";
import THREE from "../refs/three";

let target: SimpleVec3;

const MAX_DIST = 3;
const SPAM_AMOUNT = 1e3;

export default function teleport(to: SimpleVec3) {
	return new Promise<void>((res, rej) => {
		target = to;

		let failed = 0;
		Bus.onceB("serverMove", ({ data: { player, setback, pos } }: CancelableWrapper<ServerMove>) => {
			if (!player.hasOwnership || setback) return false;
			const pVec = new THREE.Vec3().fromArray(pos);
			const distance = pVec.distanceTo(player.pos);
			if (distance >= MAX_DIST) {
				if (failed++ > SPAM_AMOUNT) {
					rej(`too distanced from: ${distance}`);
					return true;
				}
				return false;
			}
			player.setPosition(pVec);
			res();
			return true;
		});
		Bus.onceB("gameTick", () => {
			const { player } = game;
			if (!player) {
				rej("teleport called while player hasn't spawned yet");
				return true;
			}
			const targetA = target.toArray();
			const rot = player.lookRot.toArray();
			for (let i = 0; i < SPAM_AMOUNT; i++) {
				sendPosSilently(targetA, rot);
			}
			sendPosSilently(player.rigidBody.pos.toArray(), rot);
		});
	});
}
