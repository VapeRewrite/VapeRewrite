/** Minimal 3D vector helpers that do not depend on the page's THREE instance. */

export function eyePos(player: any): { x: number; y: number; z: number } {
	const eyeH = player.eyeH ?? 1.62;
	return {
		x: player.pos.x,
		y: player.pos.y + (player.prone ? 0.38 : player.crouch ? 1.1 : eyeH),
		z: player.pos.z,
	};
}

/**
 * Chest position of an entity, matching the game's own target helper:
 * model-backed entities use the animated spine joints, so crouching/prone
 * poses are tracked exactly; otherwise fall back to the pose offsets.
 */
export function bodyPos(ent: any): { x: number; y: number; z: number } {
	const joints = ent?.model?.J;
	const a = joints?.[0];
	const b = joints?.[1];
	if (
		!ent?.isPlayer &&
		a &&
		b &&
		typeof a.x === "number" &&
		typeof b.x === "number" &&
		typeof a.y === "number" &&
		typeof b.y === "number" &&
		typeof a.z === "number" &&
		typeof b.z === "number"
	) {
		const t = 0.62;
		return {
			x: a.x + (b.x - a.x) * t,
			y: a.y + (b.y - a.y) * t,
			z: a.z + (b.z - a.z) * t,
		};
	}

	const crouch = ent?.crouchAmt || 0;
	const prone = ent?.proneAmt || 0;
	const yaw = ent?.yaw || 0;
	const standY = 1.2 * (1 - crouch * 0.33);
	const y = standY + (0.2 - standY) * prone;
	return {
		x: ent.pos.x + Math.sin(yaw) * 0.2 * prone,
		y: ent.pos.y + y,
		z: ent.pos.z + Math.cos(yaw) * 0.2 * prone,
	};
}

export function isEnemy(ent: any, local: any): boolean {
	if (!ent || !local) return false;
	if (ent === local || !ent.alive || ent.off) return false;
	return ent.team !== local.team;
}

export function isPlayerEntity(ent: any): boolean {
	return !!ent?.isPlayer;
}

export function wrapAngle(a: number): number {
	return Math.atan2(Math.sin(a), Math.cos(a));
}
