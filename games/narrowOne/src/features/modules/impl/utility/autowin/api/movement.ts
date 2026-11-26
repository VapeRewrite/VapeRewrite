import type { Vector3 } from "three";

import gameRefs from "@/utils/refs/game";
import THREE from "@/utils/refs/three";

export default class Movement {
	#movePath: Vector3[] = [];
	#moving = false;
	#lastMove = -1;
	#destination: Vector3 | null = null;

	constructor(private readonly getSpeed: () => number) {}

	get moving() {
		return this.#moving;
	}

	get hasPath() {
		return this.#movePath.length > 0;
	}

	moveTo(destination: Vector3, from?: Vector3) {
		const player = gameRefs.player;
		if (!player) return;

		this.#destination = destination.clone();

		const start = from ?? player.pos;
		const distance = start.distanceTo(destination);

		this.#movePath = [];

		if (distance === 0) return;

		const steps = Math.ceil(distance / this.getSpeed());

		for (let i = 1; i <= steps; i++) {
			const current = new THREE.Vec3().lerpVectors(start, destination, i / steps);

			const previous = new THREE.Vec3().lerpVectors(start, destination, (i - 1) / steps);

			this.#movePath.push(current.sub(previous));
		}

		this.#moving = false;
	}

	recalculate(position: Vector3) {
		if (!this.#destination) return;

		this.moveTo(this.#destination, position);
	}

	clear() {
		this.#movePath = [];
		this.#destination = null;
		this.#moving = false;
	}

	tick(): boolean {
		if (!this.#movePath.length) return false;

		const player = gameRefs.player;
		if (!player) return false;

		const velocity = this.#movePath.shift();
		if (!velocity) return false;

		player.rigidBody.velocity.copy(velocity);
		this.#lastMove = performance.now();

		return true;
	}

	get lastMove() {
		return this.#lastMove;
	}
}
