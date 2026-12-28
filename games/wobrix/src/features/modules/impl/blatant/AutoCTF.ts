import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData } from "@/events";
import { findCtfStateFunction, findNetIdFunction, getRuntimeAreaPoints } from "@/utils/discover";
import Refs from "@/utils/refs/game";

const w = (unsafeWindow ?? window) as any;

interface FlagHome {
	x: number;
	y: number;
	z: number;
}

function distXZ(a: { x: number; z: number }, b: { x: number; z: number }): number {
	return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Auto-win for objective modes: CTF flag loops, Domination point captures and
 * Hardpoint holding. Teleports the local player directly to the objective.
 */
export default class AutoCTF extends Mod {
	name = "AutoCTF";
	category = Category.BLATANT;

	readonly #returnFlagSetting = this.createToggleSetting("Return Own Flag", true);

	#ownHome: FlagHome | undefined;
	#enemyHome: FlagHome | undefined;
	#domTarget: any;
	#player: any;

	#localId(): string {
		const fn = findNetIdFunction();
		if (!fn) return "";
		try {
			return String(Reflect.apply(fn.fn, w, [this.#player]) ?? "");
		} catch {
			return "";
		}
	}

	#teleport(ent: any, pos: { x: number; y: number; z: number }) {
		if (typeof ent.pos?.set === "function") ent.pos.set(pos.x, pos.y, pos.z);
		else {
			ent.pos.x = pos.x;
			ent.pos.y = pos.y;
			ent.pos.z = pos.z;
		}
		if (ent.vel) {
			ent.vel.x = 0;
			ent.vel.z = 0;
		}
		if (typeof ent.vy === "number") ent.vy = 0;
		ent.onGround = true;
	}

	/** Returns true when the match actually has CTF flag state. */
	#tickCtf(ent: any): boolean {
		const stateFn = findCtfStateFunction();
		if (!stateFn) return false;
		let snap: any;
		try {
			snap = Reflect.apply(stateFn.fn, w, []);
		} catch {
			return false;
		}
		const f = snap?.f;
		if (!Array.isArray(f) || f.length < 2) return false;

		const team = ent.team === 1 ? 1 : 0;
		const enemy = f[1 - team];
		const own = f[team];
		if (!Array.isArray(enemy) || !Array.isArray(own) || enemy.length < 5 || own.length < 5) {
			return true;
		}

		const enemyAt = enemy[0] | 0;
		const ownAt = own[0] | 0;
		const enemyPos = { x: +enemy[2], y: +enemy[3], z: +enemy[4] };
		const ownPos = { x: +own[2], y: +own[3], z: +own[4] };
		if (![enemyPos.x, enemyPos.y, enemyPos.z, ownPos.x, ownPos.y, ownPos.z].every(Number.isFinite)) {
			return true;
		}

		// At `at === 0` a flag sits at its home base, so its current position is home.
		if (enemyAt === 0) this.#enemyHome = { ...enemyPos };
		if (ownAt === 0) this.#ownHome = { ...ownPos };

		const localId = this.#localId();
		const enemyBy = typeof enemy[1] === "string" ? enemy[1] : "";
		const nearCarrier =
			distXZ(enemyPos, ent.pos) < 3 &&
			Math.abs(enemyPos.y - ent.pos.y) <= 2.2;
		const carryingEnemyFlag =
			enemyAt === 1 &&
			((!!localId && enemyBy === localId) || nearCarrier);

		if (carryingEnemyFlag) {
			// If our flag is lying on the ground, return it first so a capture can count.
			if (ownAt === 2 && this.#returnFlagSetting.value()) {
				this.#teleport(ent, ownPos);
				return true;
			}
			// Enemy flag must be taken home and our flag must be at base.
			if (ownAt === 0 && this.#ownHome) {
				this.#teleport(ent, this.#ownHome);
			}
			return true;
		}

		// Not carrying: grab the enemy flag from its base or pick up a dropped one.
		if (enemyAt === 0 && this.#enemyHome) {
			this.#teleport(ent, this.#enemyHome);
		} else if (enemyAt === 2) {
			this.#teleport(ent, enemyPos);
		}
		return true;
	}

	#tickArea(ent: any, mode?: string): boolean {
		const points = getRuntimeAreaPoints();
		if (points.length === 0) return false;

		const team = ent.team === 1 ? 1 : 0;

		// Hardpoint: stay on the single moving area.
		if (mode === "hp" || points.length === 1) {
			const point = points[0];
			this.#teleport(ent, point);
			return true;
		}

		// Domination: capture the best enemy/neutral point, then move to the next.
		const notOwned = points.filter((p) => p.owner !== team);
		if (notOwned.length === 0) {
			// All points held: defend whichever one is being retaken.
			let danger: any;
			let worstMargin = 0.98;
			for (const p of points) {
				const margin = team === 0 ? p.v : -p.v;
				if (p.contest || margin < worstMargin) {
					worstMargin = margin;
					danger = p;
				}
			}
			if (danger) this.#teleport(ent, danger);
			return true;
		}

		// Prefer uncontested points and points closest to flipping to our team.
		const progress = (p: any) => (team === 0 ? p.v : -p.v);
		let target = this.#domTarget;
		if (!target || target.owner === team || !notOwned.includes(target)) {
			target = undefined;
		}
		// If the current point is contested, try another uncontested one.
		if (target?.contest) {
			const alternative = notOwned.find((p) => !p.contest);
			if (alternative) target = alternative;
		}
		if (!target) {
			const pool = notOwned.filter((p) => !p.contest);
			const candidates = pool.length > 0 ? pool : notOwned;
			target = [...candidates].sort((a, b) => progress(b) - progress(a))[0];
		}
		this.#domTarget = target;
		if (target) this.#teleport(ent, target);
		return true;
	}

	@Bus.Subscribe("postMove")
	private onPostMove({ ent }: MoveData) {
		if (!ent?.alive || !ent.isPlayer) return;
		this.#player = ent;

		const mode = Refs.matchState?.mode as string | undefined;
		if (mode === "ctf") {
			this.#tickCtf(ent);
			return;
		}
		if (mode === "dom" || mode === "hp") {
			this.#tickArea(ent, mode);
			return;
		}
		if (mode) return;

		// Fallback when the match state isn't readable (strict CSP): infer the
		// mode from live CTF flags / rendered area points.
		if (this.#tickCtf(ent)) return;
		this.#tickArea(ent);
	}

	protected onDisable(): void {
		this.#ownHome = undefined;
		this.#enemyHome = undefined;
		this.#domTarget = undefined;
		this.#player = undefined;
	}
}
