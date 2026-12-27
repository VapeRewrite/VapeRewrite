import type Fly from "./index";
import type { SliderSetting } from "@vape-rewrite/core";
import type { CPacketPlayerReconciliation } from "@wq2/miniblox-sdk";

import { SubModule } from "@vape-rewrite/core";

import { Subscribe } from "@/event/Bus";
import isKeyDown from "@/utils/input/key";
import getMoveDirection from "@/utils/movement/movement";
import Miniblox from "@/utils/refs/miniblox";

type RawPlayer = Record<string, unknown>;
type ReconHandler = (packet: CPacketPlayerReconciliation) => void;

/**
 * Server-authoritative flight for the New AC (the AC that sends CPacketPlayerReconciliation).
 *
 * The New AC accepts client-claimed positions while they stay inside its accept window
 * (~1-1.5 blocks of lead; ~2-2.5 before it freezes). The lead guard below holds flight
 * inside that window so the server keeps following instead of freezing/rolling back.
 * Reset reconciliation packets are swallowed so their teleport does not interrupt flight.
 */
export default class ServerSub extends SubModule<Fly> {
	readonly speedSetting: SliderSetting = this.createSliderSetting(
		"Server Speed",
		0.18,
		0.05,
		1.5,
		0.01,
	);
	readonly verticalSetting: SliderSetting = this.createSliderSetting(
		"Server Vertical",
		0.1,
		0.05,
		1.0,
		0.01,
	);
	/** Max lead in blocks ahead of the server's authoritative position (0 = guard off). */
	readonly leadSetting: SliderSetting = this.createSliderSetting("Lead", 1.0, 0, 2.5, 0.05);

	private handlerKey?: string;
	private originalHandler?: ReconHandler;
	private patchedPlayer?: RawPlayer;
	private serverPos: { x: number; y: number; z: number } | null = null;

	/** The New AC's reconciliation handler is obfuscated; find it by its distinctive body. */
	private findReconHandler(player: RawPlayer): string | undefined {
		const isReconHandler = (fn: unknown) => {
			if (typeof fn !== "function") return false;
			let src = "";
			try {
				src = Function.prototype.toString.call(fn);
			} catch {
				return false;
			}
			return src.includes("lastProcessedInput") && src.includes("setPosition");
		};

		// Some builds define the handler as a per-instance property.
		for (const key of Object.getOwnPropertyNames(player)) {
			if (key === "constructor") continue;
			let fn: unknown;
			try {
				fn = player[key];
			} catch {
				continue;
			}
			if (isReconHandler(fn)) return key;
		}

		// Otherwise it lives on a parent class prototype, so walk the whole chain.
		let proto = Object.getPrototypeOf(player) as RawPlayer | null;
		for (let depth = 0; proto && proto !== Object.prototype && depth < 8; depth++) {
			for (const key of Object.getOwnPropertyNames(proto)) {
				if (key === "constructor") continue;
				let fn: unknown;
				try {
					fn = proto[key];
				} catch {
					continue;
				}
				if (isReconHandler(fn)) return key;
			}
			proto = Object.getPrototypeOf(proto) as RawPlayer | null;
		}
		return undefined;
	}

	/** Replace the game's reconciliation handler; record the server position and drop resets. */
	private ensurePatched(): void {
		const raw = Miniblox.game?.player as unknown as RawPlayer | undefined;
		if (!raw) return;

		if (this.patchedPlayer !== raw) {
			this.patchedPlayer = raw;
			this.handlerKey = undefined;
			this.originalHandler = undefined;
			this.serverPos = null;
		}

		if (!this.handlerKey || !this.originalHandler) {
			const key = this.findReconHandler(raw);
			if (!key) return;
			const fn = raw[key];
			if (typeof fn !== "function") return;
			this.handlerKey = key;
			this.originalHandler = fn as ReconHandler;
		} else if (raw[this.handlerKey] !== this.onRecon) {
			// The handler was restored or replaced behind our back; keep the current original.
			const fn = raw[this.handlerKey];
			if (typeof fn !== "function") return;
			this.originalHandler = fn as ReconHandler;
		}

		if (raw[this.handlerKey] !== this.onRecon) {
			try {
				raw[this.handlerKey] = this.onRecon;
			} catch {}
		}
	}

	private onRecon = (packet: CPacketPlayerReconciliation): void => {
		try {
			const p = packet as unknown as { x?: number; y?: number; z?: number; reset?: boolean };
			if (typeof p?.x === "number" && typeof p?.y === "number" && typeof p?.z === "number") {
				this.serverPos = { x: p.x, y: p.y, z: p.z };
			}
			// Let the game handle normal reconciliations (ackId / pending input bookkeeping);
			// skip reset packets entirely so their teleport and motion reset are ignored.
			if (!p?.reset && this.originalHandler && this.patchedPlayer) {
				this.originalHandler.call(this.patchedPlayer, packet);
			}
		} catch {}
	};

	@Subscribe("connect")
	private onConnect(): void {
		this.serverPos = null;
	}

	@Subscribe("playerTick")
	onTick(): void {
		this.ensurePatched();
		const { player } = Miniblox;
		if (!player) return;

		const dir = getMoveDirection(this.speedSetting.value());
		let mx = dir.x;
		let mz = dir.z;

		const up = isKeyDown("Space");
		const down = isKeyDown("ShiftLeft") || isKeyDown("ShiftRight");
		let my = up ? this.verticalSetting.value() : down ? -this.verticalSetting.value() : 0;

		// Lead guard: stop moving away once the lead reaches the limit so the server's
		// authoritative position keeps adopting our claims instead of freezing.
		const max = this.leadSetting.value();
		const sp = this.serverPos;
		if (max > 0 && sp) {
			const hx = player.pos.x - sp.x;
			const hz = player.pos.z - sp.z;
			const hlead = Math.hypot(hx, hz);
			if (hlead >= max) {
				const ux = hlead > 1e-6 ? hx / hlead : 0;
				const uz = hlead > 1e-6 ? hz / hlead : 0;
				const outward = mx * ux + mz * uz;
				if (outward > 0) {
					mx -= ux * outward;
					mz -= uz * outward;
				}
			}
			const vy = player.pos.y - sp.y;
			if (vy >= max && my > 0) my = 0;
			if (vy <= -max && my < 0) my = 0;
		}

		player.motion.x = mx;
		player.motion.z = mz;
		player.motion.y = my;
	}

	onEnable(): void {
		this.serverPos = null;
		this.ensurePatched();
	}

	onDisable(): void {
		const raw = Miniblox.game?.player as unknown as RawPlayer | undefined;
		if (
			raw &&
			this.patchedPlayer === raw &&
			this.handlerKey &&
			this.originalHandler &&
			raw[this.handlerKey] === this.onRecon
		) {
			try {
				raw[this.handlerKey] = this.originalHandler;
			} catch {}
		}
		this.handlerKey = undefined;
		this.originalHandler = undefined;
		this.patchedPlayer = undefined;
		this.serverPos = null;

		const { player } = Miniblox;
		if (!player) return;
		player.motion.x = Math.max(Math.min(player.motion.x, 0.3), -0.3);
		player.motion.z = Math.max(Math.min(player.motion.z, 0.3), -0.3);
	}

	getTag(): string {
		return `Server ${this.speedSetting.value().toFixed(2)}`;
	}
}
