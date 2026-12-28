import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { MoveData, SnapshotData } from "@/events";
import { getLocalEntity } from "@/hooks/moveHook";
import { ensureSnapshotHook } from "@/hooks/snapshotHook";
import {
	clearRuntimeEntities,
	findGrenadeSpawnFunction,
	findLocalControllerState,
	findLocalShotFeedbackFunction,
	findNetEventFunction,
	findRayFunction,
	findRecoilFunction,
	findReloadFunction,
	findWeaponSwitchFunction,
	getRuntimeEntities,
} from "@/utils/discover";
import {
	MELEE_ATTACK_INTERVAL,
	drawMelee,
	getMeleeReach,
	hasAnyGunAmmo,
	performMeleeHit,
	triggerMeleeSwing,
} from "@/utils/melee";
import Refs from "@/utils/refs/game";
import { bodyPos } from "@/utils/vec";

interface SpoofState {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
}

const w = (unsafeWindow ?? window) as any;

function slotAmmo(slot: any): number {
	if (!slot?.def) return 0;
	return (Number(slot.mag) || 0) + (Number(slot.reserve) || 0);
}

export default class TPAura extends Mod {
	name = "TPAura";
	category = Category.BLATANT;

	readonly #rangeSetting = this.createSliderSetting("Range", 30, 1, 100, 0.5);
	readonly #distanceSetting = this.createSliderSetting("TP Distance", 1.6, 0.5, 5, 0.1);
	readonly #grenadeSetting = this.createToggleSetting("Use Grenades", true);

	#spoof: SpoofState | undefined;
	#spoofShots = 0;
	#nextMeleeAt = 0;
	#nextGrenadeAt = 0;
	#player: any;
	#arms: any;
	#nadePlayer: any;
	#virtualNades = -1;
	#lastDomNades = 0;
	#lastNadeType = "";


	#reset() {
		this.#spoof = undefined;
	}

	#syncPlayer(player: any) {
		const arms = player?.arms;
		if (this.#player !== player || this.#arms !== arms) {
			// A new match or respawn gets a fresh player/arms object; drop all
			// target state and old-match entities.
			this.#player = player;
			this.#arms = arms;
			this.#nextMeleeAt = 0;
			this.#nextGrenadeAt = 0;
			this.#nadePlayer = undefined;
			this.#virtualNades = -1;
			this.#lastDomNades = 0;
			this.#lastNadeType = "";
			this.#reset();
			clearRuntimeEntities();
		}
	}

	/**
	 * Rewrites the outbound local-player snapshot. The live player is never
	 * moved or given fire input; only the state sent to peers is spoofed.
	 */
	#applySnapshot(ent: any, snapshot: any) {
		const spoof = this.#spoof;
		if (!spoof || !snapshot) return;
		const local = this.#player || getLocalEntity();
		if (!local || ent !== local) return;
		const s = snapshot.s;
		if (!Array.isArray(s) || s.length < 5) return;
		const r3 = (v: number) => Math.round(v * 1000) / 1000;
		// Leave s[0..2] (position) as the real local position. Rewriting it to
		// the teleport spot made the server see repeated impossible position
		// jumps ("sustained excessive speed") right before confirmed kills.
		// Hit events are still valid because the host trusts client-computed
		// damage and only uses the snapshot position for remote rendering.
		s[3] = r3(spoof.yaw);
		s[4] = r3(spoof.pitch);
		if (s.length > 6) {
			s[5] = 0;
			s[6] = 0;
		}
		if (typeof snapshot.f === "number") snapshot.f += this.#spoofShots;
	}

	/** A throwaway shooter view used only for hit raycasts. */
	#makeRayShooter(player: any, arms: any, pos: SpoofState): any {
		const p = player.pos.clone();
		p.set(pos.x, pos.y, pos.z);
		const v = player.vel ? player.vel.clone() : player.pos.clone();
		if (v.set) v.set(0, 0, 0);
		const muzzle = player.pos.clone();
		muzzle.set(pos.x, pos.y + (player.eyeH ?? 1.62), pos.z);
		return {
			isPlayer: false,
			isRemote: false,
			netBot: true,
			netId: undefined,
			alive: true,
			team: player.team,
			kcI: player.kcI,
			pk: player.pk,
			dmgMul: player.dmgMul,
			pos: p,
			vel: v,
			yaw: pos.yaw,
			pitch: pos.pitch,
			onGround: player.onGround ?? true,
			crouch: false,
			crouchAmt: 0,
			prone: false,
			proneAmt: 0,
			arms,
			netQ: player.netQ || (player.netQ = { seq: 0, list: [] }),
			model: {
				gun: { localToWorld: (vec: any) => vec, muzzleLocal: muzzle },
			},
		};
	}

	#readGrenadesFromDom(): { count: number; type: string } | undefined {
		const el = document.getElementById("nades");
		if (!el) return undefined;
		const icons = Array.from(el.querySelectorAll("i"));
		if (icons.length === 0) return undefined;
		let count = 0;
		let type = "frag";
		for (const icon of icons) {
			const cls = typeof icon.className === "string" ? icon.className : "";
			if (!/\boff\b/.test(cls)) count++;
			if (/\bflash\b/.test(cls)) type = "flash";
			else if (/\bsmoke\b/.test(cls)) type = "smoke";
			else if (/\bknife\b/.test(cls)) type = "knife";
		}
		return { count, type };
	}

	/** Current grenade count/type, preferring the live controller state. */
	#getGrenades(player: any): { count: number; type: string; state: any; ctrl: any } {
		const ctrl = findLocalControllerState();
		if (ctrl) {
			return {
				count: Math.max(0, Number(ctrl.nades) || 0),
				type: typeof ctrl.nadeType === "string" ? ctrl.nadeType : "frag",
				state: ctrl.nadeState,
				ctrl,
			};
		}

		const dom = this.#readGrenadesFromDom();
		if (!dom) return { count: 0, type: "frag", state: undefined, ctrl: undefined };
		if (
			this.#nadePlayer !== player ||
			this.#virtualNades < 0 ||
			this.#lastNadeType !== dom.type
		) {
			this.#nadePlayer = player;
			this.#virtualNades = dom.count;
			this.#lastDomNades = dom.count;
			this.#lastNadeType = dom.type;
		} else if (dom.count < this.#lastDomNades) {
			// A real throw/pickup changed the HUD; never let a HUD rewrite add
			// virtual grenades back after TPAura used one of its tracked ones.
			this.#virtualNades = Math.min(this.#virtualNades, dom.count);
			this.#lastDomNades = dom.count;
		}
		return {
			count: Math.max(0, this.#virtualNades),
			type: dom.type,
			state: undefined,
			ctrl: undefined,
		};
	}

	#consumeGrenade(info: { type: string; ctrl: any }): boolean {
		if (info.ctrl) {
			info.ctrl.nades = Math.max(0, (Number(info.ctrl.nades) || 0) - 1);
			return true;
		}
		if (this.#virtualNades <= 0) return false;
		this.#virtualNades--;
		this.#lastDomNades = this.#virtualNades;
		// Reflect the use in the HUD when we only have the DOM to go on.
		const el = document.getElementById("nades");
		if (el) {
			const icons = Array.from(el.querySelectorAll("i"));
			for (let i = icons.length - 1; i >= 0; i--) {
				const icon = icons[i];
				if (!icon.classList.contains("off")) {
					icon.classList.add("off");
					break;
				}
			}
		}
		return true;
	}

	/** Spawn a grenade directly at the victim and mirror the native throw event. */
	#throwGrenade(player: any, target: { x: number; y: number; z: number }, type: string): boolean {
		const spawnFn = findGrenadeSpawnFunction();
		if (!spawnFn) return false;
		const fuse = 0.12;
		let pos: any;
		let vel: any;
		try {
			pos = player.pos.clone();
			pos.set(target.x, target.y, target.z);
			vel = player.pos.clone();
			vel.set(0, 0, 0);
			Reflect.apply(spawnFn.fn, w, [player, pos, vel, fuse, type]);
		} catch {
			return false;
		}
		const netFn = findNetEventFunction();
		if (netFn) {
			const r2 = (v: number) => Math.round(v * 100) / 100;
			try {
				Reflect.apply(netFn.fn, w, [
					{
						k: "nade",
						px: r2(target.x),
						py: r2(target.y),
						pz: r2(target.z),
						vx: 0,
						vy: 0,
						vz: 0,
						fu: r2(fuse),
						ty: type,
					},
					player,
				]);
			} catch {}
		}
		return true;
	}

	@Bus.Subscribe("preMove")
	private onPreMove({ ent }: MoveData) {
		const player = ent;
		if (!player?.alive || !player.isPlayer) {
			this.#reset();
			return;
		}

		this.#syncPlayer(player);
		ensureSnapshotHook();

		const arms = player.arms;
		const slots = arms?.slots;
		const origin = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
		const range = this.#rangeSetting.value();
		let best: any;
		let bestDist = range;
		let bestTarget: { x: number; y: number; z: number } | undefined;

		const candidates = new Set<any>(getRuntimeEntities());
		for (const e of Refs.entities) candidates.add(e);
		for (const enemy of candidates) {
			if (!enemy || enemy === player || enemy.off || !enemy.alive) continue;
			if (enemy.team === player.team) continue;
			if (!enemy.pos || typeof enemy.pos.x !== "number") continue;
			const target = bodyPos(enemy);
			const dx = target.x - origin.x;
			const dy = target.y - (origin.y + (player.eyeH ?? 1.62));
			const dz = target.z - origin.z;
			const dist = Math.hypot(dx, dy, dz);
			if (dist < 0.05 || dist > bestDist) continue;
			bestDist = dist;
			best = enemy;
			bestTarget = target;
		}

		if (!best || !bestTarget) {
			this.#reset();
			return;
		}

		const meleeOnly = !hasAnyGunAmmo(player);

		// Teleport directly behind the target. The target forward vector is
		// (-sin(yaw), -cos(yaw)), so directly behind is (sin(yaw), cos(yaw)).
		const target = bestTarget;
		const targetYaw = best.yaw ?? 0;
		const angle = targetYaw;
		const configuredStandOff = this.#distanceSetting.value();
		const standOff = meleeOnly
			? Math.min(configuredStandOff, Math.max(0.6, getMeleeReach(player) - 0.3))
			: configuredStandOff;
		const tx = target.x + Math.sin(angle) * standOff;
		const tz = target.z + Math.cos(angle) * standOff;
		const ty = best.pos.y;

		const eyeY = ty + (player.eyeH ?? 1.62);
		const dx = target.x - tx;
		const dy = target.y - eyeY;
		const dz = target.z - tz;
		const flat = Math.hypot(dx, dz);
		const yaw = Math.atan2(-dx, -dz);
		const pitch = Math.atan2(dy, flat);

		this.#spoof = { x: tx, y: ty, z: tz, yaw, pitch };

		if (meleeOnly) {
			const now = performance.now() / 1000;
			if (this.#grenadeSetting.value()) {
				const nade = this.#getGrenades(player);
				if (nade.count > 0 && nade.type !== "knife" && !nade.state) {
					if (now < this.#nextGrenadeAt) return;
					if (!this.#throwGrenade(player, bestTarget, nade.type)) return;
					if (!this.#consumeGrenade(nade)) return;
					this.#nextGrenadeAt = now + 0.75;
					return;
				}
			}
			if (now < this.#nextMeleeAt) return;
			drawMelee();
			const hit = performMeleeHit(player, best);
			if (!hit) return;
			this.#nextMeleeAt = now + MELEE_ATTACK_INTERVAL;
			triggerMeleeSwing();
			return;
		}

		if (!Array.isArray(slots) || typeof arms.cur !== "number" || !slots[arms.cur]) {
			this.#reset();
			return;
		}

		// While reloading there is nothing to shoot; don't send a fake position.
		const reloading = !!(arms.reload || player.reload || arms.autoReload > 0);
		if (reloading) {
			this.#spoof = undefined;
			return;
		}

		const curSlot = slots[arms.cur];
		if (slotAmmo(curSlot) <= 0) {
			this.#spoof = undefined;
			if ((arms.switching ?? 0) > 0 || player.busy) return;
			let switchIndex = -1;
			let bestAmmo = 0;
			for (let i = 0; i < slots.length; i++) {
				if (i === arms.cur) continue;
				const ammo = slotAmmo(slots[i]);
				if (ammo > bestAmmo) {
					bestAmmo = ammo;
					switchIndex = i;
				}
			}
			if (switchIndex >= 0) {
				const switchFn = findWeaponSwitchFunction();
				if (switchFn) {
					try {
						Reflect.apply(switchFn.fn, w, [player, switchIndex]);
					} catch {}
				}
			}
			return;
		}

		if (
			(arms.switching ?? 0) > 0 ||
			player.busy ||
			(arms.boltT ?? 0) > 0 ||
			(arms.fireCd ?? 0) > 0
		) {
			return;
		}

		const spoof = this.#spoof;
		const shooter = this.#makeRayShooter(player, arms, spoof);

		if ((curSlot.mag ?? 0) <= 0) {
			if ((curSlot.reserve ?? 0) > 0) {
				const reloadFn = findReloadFunction();
				if (reloadFn) {
					try {
						Reflect.apply(reloadFn.fn, w, [player]);
					} catch {}
				}
			}
			this.#spoof = undefined;
			return;
		}

		const rayFn = findRayFunction();
		if (!rayFn) return;

		const def = curSlot.def;
		if (!def) return;

		const dist = Math.hypot(dx, dy, dz);
		if (dist < 0.001) return;
		const dir = player.pos.clone();
		dir.set(dx / dist, dy / dist, dz / dist);

		// Consume ammo and rate-limit exactly like one trigger pull.
		curSlot.mag--;
		arms.shots = (arms.shots || 0) + 1;
		arms.fireCd = 60 / (def.rpm || 600);
		if (def.auto) arms.bloom = Math.min(0.03, (arms.bloom || 0) + 0.003);
		if (curSlot.mag === 0 && (curSlot.reserve ?? 0) > 0) arms.autoReload = 0.3;

		const eye = player.pos.clone();
		eye.set(spoof.x, spoof.y + (player.eyeH ?? 1.62), spoof.z);
		const localEye = player.pos.clone();
		localEye.set(player.pos.x, player.pos.y + (player.eyeH ?? 1.62), player.pos.z);
		const pellets = Math.max(1, def.pellets || 1);
		let hitAny = false;
		for (let i = 0; i < pellets; i++) {
			try {
				// The hit ray starts at the spoofed spot, while the visible tracer
				// starts from the local camera so the shot looks like it came from us.
				const hit = Reflect.apply(rayFn.fn, w, [
					shooter,
					eye,
					dir,
					def,
					i === 0 ? localEye : null,
					true,
					shooter.dmgMul || 1,
				]);
				if (hit) hitAny = true;
			} catch {}
		}

		// Play the same first-person feedback the gun's real shot path does
		// (muzzle flash, smoke, casing, view kick and gunshot audio).
		try {
			let kv = 0;
			let kh = 0;
			const recoilFn = findRecoilFunction();
			if (recoilFn) {
				const speed2d = Math.hypot(player.vel?.x || 0, player.vel?.z || 0);
				const rec = Reflect.apply(recoilFn.fn, w, [player, def, arms.burstN || 0, 0, speed2d]);
				if (rec) {
					kv = Number(rec.kv) || 0;
					kh = Number(rec.kh) || 0;
				}
			}
			const feedbackFn = findLocalShotFeedbackFunction();
			if (feedbackFn) {
				Reflect.apply(feedbackFn.fn, w, [def, 0, dir, localEye, kv, kh, hitAny]);
			}
		} catch {}
		this.#spoofShots++;
	}

	@Bus.Subscribe("snapshot")
	private onSnapshot(data: SnapshotData) {
		this.#applySnapshot(data.ent, data.snapshot);
	}

	protected onEnable(): void {
		ensureSnapshotHook();
	}

	protected onDisable(): void {
		this.#reset();
		this.#player = undefined;
		this.#arms = undefined;
	}

	getTag(): string {
		return `${this.#rangeSetting.value()}m`;
	}
}
