import { Category, Mod } from "@vape-rewrite/core";
import { showNotification } from "@vape-rewrite/ui-api";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import {
	findLeaveLobbyFunction,
	findLeaveMatchFunction,
	findNetworkState,
	findQuickMatchFunction,
	getRuntimeEntities,
} from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;

const DEFAULT_STAFF_USERNAMES = ["Rebios"];

type PageFn = { name: string; fn: Function };

function normalizeName(value: any): string {
	return String(value ?? "")
		.toLowerCase()
		.trim()
		.replace(/^@+/, "")
		.replace(/[\s_.-]+/g, "");
}

export default class AntiStaff extends Mod {
	name = "AntiStaff";
	category = Category.UTILITY;

	readonly #actionSetting = this.createDropdownSetting(
		"Action",
		["Alert", "Leave", "Requeue"],
		"Alert",
	);
	readonly #staffSetting = this.createTextBoxSetting(
		"Additional staff usernames",
		"",
		"name1, name2",
	);

	#lastCheck = 0;
	#absentSince = 0;
	#handled = new Set<string>();
	#pendingRequeue: ReturnType<typeof setTimeout> | undefined;
	#parsedSource = "";
	#parsedStaff = new Set<string>();

	#refreshList() {
		const source = String(this.#staffSetting.value() ?? "");
		if (source === this.#parsedSource) return this.#parsedStaff;
		this.#parsedSource = source;
		const parsed = new Set<string>();
		for (const name of DEFAULT_STAFF_USERNAMES) {
			const normalized = normalizeName(name);
			if (normalized) parsed.add(normalized);
		}
		for (const part of source.split(/[\n,;]+/)) {
			const normalized = normalizeName(part);
			if (normalized) parsed.add(normalized);
		}
		this.#parsedStaff = parsed;
		return parsed;
	}

	#isStaffName(raw: any, forced = false): boolean {
		const normalized = normalizeName(raw);
		if (!normalized) return false;
		if (forced) return true;
		return this.#refreshList().has(normalized);
	}

	#collectStaff(): Map<string, string> {
		const found = new Map<string, string>();
		const check = (raw: any, forced = false) => {
			if (!this.#isStaffName(raw, forced)) return;
			const key = normalizeName(raw);
			if (!found.has(key)) found.set(key, String(raw));
		};

		const state = findNetworkState();
		if (state) {
			const me = state.me;
			const players = state.players;
			if (players && typeof players.forEach === "function") {
				players.forEach((player: any, id: any) => {
					if (!player || id === me || player.id === me) return;
					const forced =
						player.moderator === true ||
						player.admin === true ||
						player.staff === true ||
						player.role === "moderator" ||
						player.role === "admin" ||
						player.role === "staff";
					check(player.n ?? player.name ?? player.username ?? id, forced);
					if (player.name && player.name !== player.n) check(player.name, forced);
					if (player.username) check(player.username, forced);
					if (player.u) check(player.u, forced);
				});
			}
		}

		// Fallback when lexical page state is unavailable (e.g. blocked eval):
		// remote player entities still carry the display name seen in the match.
		for (const entity of getRuntimeEntities()) {
			if (!entity || !entity.isRemote || entity.remoteBot) continue;
			check(entity.name);
		}

		return found;
	}

	#roomKey(): string {
		const state = findNetworkState();
		if (state) {
			const code = state.code || state.hostId || state.me;
			if (typeof code === "string" && code) return code;
		}
		return "room";
	}

	#invoke(fn: PageFn | undefined, args: any[] = []) {
		if (!fn) return;
		try {
			const target = typeof w[fn.name] === "function" ? w[fn.name] : fn.fn;
			Reflect.apply(target, w, args);
		} catch {}
	}

	#leaveRoom() {
		this.#invoke(findLeaveMatchFunction());
		this.#invoke(findLeaveLobbyFunction());
	}

	#triggerAction(label: string) {
		const action = String(this.#actionSetting.value() ?? "Alert");
		if (action === "Alert") {
			showNotification("AntiStaff", `Staff detected: ${label}`, "alert", 3000);
			return;
		}
		if (action === "Leave") {
			this.#leaveRoom();
			return;
		}
		if (action === "Requeue") {
			this.#leaveRoom();
			if (this.#pendingRequeue !== undefined) clearTimeout(this.#pendingRequeue);
			this.#pendingRequeue = setTimeout(() => {
				this.#pendingRequeue = undefined;
				if (!this.enabled) return;
				this.#invoke(findQuickMatchFunction());
			}, 250);
		}
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		const now = performance.now();
		if (now - this.#lastCheck < 500) return;
		this.#lastCheck = now;

		const staff = this.#collectStaff();
		if (staff.size === 0) {
			if (this.#absentSince === 0) this.#absentSince = now;
			else if (now - this.#absentSince > 3000) this.#handled.clear();
			return;
		}
		this.#absentSince = 0;

		const room = this.#roomKey();
		const fresh: string[] = [];
		for (const [key, label] of staff) {
			const handleKey = `${room}:${key}`;
			if (this.#handled.has(handleKey)) continue;
			this.#handled.add(handleKey);
			fresh.push(label);
		}
		if (this.#handled.size > 500) this.#handled.clear();
		if (fresh.length === 0) return;

		this.#triggerAction(fresh.join(", "));
	}

	protected onDisable(): void {
		if (this.#pendingRequeue !== undefined) clearTimeout(this.#pendingRequeue);
		this.#pendingRequeue = undefined;
		this.#handled.clear();
		this.#absentSince = 0;
	}
}
