import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import Refs from "@/utils/refs/game";
import { bodyPos, eyePos, wrapAngle } from "@/utils/vec";

export default class Aimbot extends Mod {
	name = "Aimbot";
	category = Category.COMBAT;

	readonly #fovSetting = this.createSliderSetting("FOV", 45, 1, 180, 1);
	readonly #smoothSetting = this.createSliderSetting("Smooth", 6, 1, 30, 1);

	@Bus.Subscribe("preMove")
	private onPreMove({ ent, dt }: MoveData) {
		const player = ent;
		if (!player?.alive || !player.isPlayer) return;

		const fov = (this.#fovSetting.value() * Math.PI) / 180;
		const eye = eyePos(player);
		const curYaw = player.yaw ?? 0;
		const curPitch = player.pitch ?? 0;
		let best: { yaw: number; pitch: number } | undefined;
		let bestAngle = fov;

		for (const enemy of Refs.enemies) {
			const target = bodyPos(enemy);
			const dx = target.x - eye.x;
			const dy = target.y - eye.y;
			const dz = target.z - eye.z;
			const dist = Math.hypot(dx, dz);
			if (dist < 0.1) continue;
			const yaw = Math.atan2(-dx, -dz);
			const pitch = Math.atan2(dy, dist);
			const angle = Math.hypot(wrapAngle(yaw - curYaw), pitch - curPitch);
			if (angle < bestAngle) {
				bestAngle = angle;
				best = { yaw, pitch };
			}
		}
		if (!best) return;

		const k = 1 - Math.exp(-this.#smoothSetting.value() * 12 * dt);
		const yaw = curYaw + wrapAngle(best.yaw - curYaw) * k;
		const pitch = Math.max(
			-Math.PI / 2,
			Math.min(Math.PI / 2, curPitch + (best.pitch - curPitch) * k),
		);
		// The frame update copies the entity's yaw/pitch back into its camera state.
		player.yaw = yaw;
		player.pitch = pitch;
	}
}
