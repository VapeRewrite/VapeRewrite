import {
	findDamageFunction,
	findKnifeDrawFunction,
	findPlayerMeleeSwingFunction,
} from "./discover";
import { bodyPos } from "./vec";

const w = (unsafeWindow ?? window) as any;

interface MeleeStyleInfo {
	name: string;
	reach: number;
}

const MELEE_STYLES: Record<string, MeleeStyleInfo> = {
	knife: { name: "Knife", reach: 2.2 },
	bat: { name: "Baseball bat", reach: 2.6 },
	axe: { name: "Axe", reach: 2.4 },
	sword: { name: "Sword", reach: 2.7 },
};

export const MELEE_ATTACK_INTERVAL = 0.55;

export function getMeleeStyle(player: any): string {
	const raw = player?.model?.melee;
	const id = typeof raw === "string" ? raw.replace(/^~/, "") : "";
	return id && id in MELEE_STYLES ? id : "knife";
}

export function getMeleeReach(player: any): number {
	return MELEE_STYLES[getMeleeStyle(player)].reach;
}

export function getMeleeSourceName(player: any): string {
	return MELEE_STYLES[getMeleeStyle(player)].name;
}

/** True when the player has at least one round (magazine or reserve) left. */
export function hasAnyGunAmmo(player: any): boolean {
	const slots = player?.arms?.slots;
	if (!Array.isArray(slots) || slots.length === 0) return false;
	return slots.some(
		(slot) =>
			slot && ((Number(slot.mag) || 0) > 0 || (Number(slot.reserve) || 0) > 0),
	);
}

export function canUseMelee(player: any): boolean {
	return !hasAnyGunAmmo(player) || !!player?.arms?.knife;
}

/** Start the game's own first-person knife/melee swing animation and sound. */
export function triggerMeleeSwing(): boolean {
	const fn = findPlayerMeleeSwingFunction();
	if (!fn) return false;
	try {
		Reflect.apply(fn.fn, w, []);
		return true;
	} catch {
		return false;
	}
}

/** Draw the melee weapon if the game has it holstered (no-op when already out). */
export function drawMelee(): boolean {
	const fn = findKnifeDrawFunction();
	if (!fn) return false;
	try {
		Reflect.apply(fn.fn, w, []);
		return true;
	} catch {
		return false;
	}
}

/**
 * Apply one melee hit through the game's own damage function. This uses the
 * same 200-damage melee path as the native knife swing, including hit events,
 * kill feed, knockback and online hit packets.
 */
export function performMeleeHit(attacker: any, target: any): boolean {
	if (!attacker?.alive || !target?.alive || attacker === target) return false;
	if (target.off || target.team === attacker.team) return false;

	const damageFn = findDamageFunction();
	if (!damageFn) return false;

	const dx = target.pos.x - attacker.pos.x;
	const dz = target.pos.z - attacker.pos.z;
	const len = Math.hypot(dx, dz) || 1;
	let dir: any;
	try {
		dir = attacker.pos.clone();
		if (typeof dir.set === "function") dir.set(dx / len, 0, dz / len);
		else {
			dir.x = dx / len;
			dir.y = 0;
			dir.z = dz / len;
		}
	} catch {
		const aim = bodyPos(target);
		dir = {
			x: (aim.x - attacker.pos.x) / len,
			y: 0,
			z: (aim.z - attacker.pos.z) / len,
		};
	}

	try {
		Reflect.apply(damageFn.fn, w, [
			target,
			200,
			attacker,
			getMeleeSourceName(attacker),
			false,
			dir,
		]);
		return true;
	} catch {
		return false;
	}
}
