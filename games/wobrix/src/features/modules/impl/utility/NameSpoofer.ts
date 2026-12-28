import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import {
	findAccountState,
	findNetworkState,
	findNickCommitFunction,
	findPlatformState,
	type MovementFunction,
} from "@/utils/discover";

const w = (unsafeWindow ?? window) as any;
const STORAGE_KEY = "cod_nick";

function sanitizeName(raw: string): string {
	return String(raw ?? "")
		.replace(/[\u0000-\u001f\u007f<>]/g, "")
		.trim()
		.slice(0, 16);
}

interface SpoofedProp {
	obj: any;
	prop: string;
	original: any;
}

export default class NameSpoofer extends Mod {
	name = "NameSpooferForLARP";
	category = Category.UTILITY;

	readonly #nameSetting = this.createTextBoxSetting("Name", "", "Display name");

	#lastSource: string | undefined;
	#appliedName = "";
	#capturedStorage = false;
	#capturedNick = false;
	#originalNick: any;
	#originalStorage: string | null = null;
	#originalInput = "";

	#nickFn: MovementFunction | undefined;
	#originalNickCommit: any;
	#wrappedNickCommit: any;
	#spoofedProps: SpoofedProp[] = [];

	#ensureNickCommitHook() {
		const fn = findNickCommitFunction();
		if (!fn) return;
		this.#nickFn = fn;
		let current: any;
		try {
			current = w[fn.name];
		} catch {
			return;
		}
		if (typeof current !== "function") return;
		if (current === this.#wrappedNickCommit) return;

		const orig = current;
		const mod = this;
		const wrapped = function (this: any, ...args: any[]) {
			let result = Reflect.apply(orig, this, args);
			if (mod.enabled && mod.#appliedName) {
				const name = mod.#appliedName;
				const state = findNetworkState();
				if (state) state.nick = name;
				const input = document.getElementById("netName") as HTMLInputElement | null;
				if (input) input.value = name;
				try {
					localStorage.setItem(STORAGE_KEY, name);
				} catch {}
				result = name;
			}
			return result;
		};
		try {
			w[fn.name] = wrapped;
			this.#originalNickCommit = orig;
			this.#wrappedNickCommit = wrapped;
		} catch {}
	}

	#spoofProp(obj: any, prop: string, value: string) {
		if (!obj || typeof obj !== "object") return;
		let entry = this.#spoofedProps.find((item) => item.obj === obj && item.prop === prop);
		if (!entry) {
			let original: any;
			try {
				original = obj[prop];
			} catch {
				return;
			}
			entry = { obj, prop, original };
			this.#spoofedProps.push(entry);
		}
		try {
			if (obj[prop] !== value) obj[prop] = value;
		} catch {}
	}

	#applyAccountNames(name: string) {
		const account = findAccountState();
		if (account?.user) this.#spoofProp(account.user, "displayName", name);
		const platform = findPlatformState();
		if (platform?.user) this.#spoofProp(platform.user, "name", name);
	}

	#restoreAccountNames() {
		const applied = this.#appliedName;
		for (const entry of this.#spoofedProps) {
			try {
				if (!applied || entry.obj[entry.prop] === applied) entry.obj[entry.prop] = entry.original;
			} catch {}
		}
		this.#spoofedProps = [];
	}

	#capture(state: any) {
		if (!this.#capturedStorage) {
			this.#capturedStorage = true;
			try {
				this.#originalStorage = localStorage.getItem(STORAGE_KEY);
			} catch {}
			const input = document.getElementById("netName") as HTMLInputElement | null;
			this.#originalInput = input?.value ?? "";
		}
		if (state && !this.#capturedNick) {
			this.#capturedNick = true;
			this.#originalNick = state.nick;
		}
	}

	#restore() {
		if (!this.#capturedStorage && !this.#capturedNick) return;
		try {
			if (localStorage.getItem(STORAGE_KEY) === this.#appliedName) {
				if (this.#originalStorage === null) localStorage.removeItem(STORAGE_KEY);
				else localStorage.setItem(STORAGE_KEY, this.#originalStorage);
			}
		} catch {}
		const state = findNetworkState();
		if (state && this.#capturedNick && this.#appliedName && state.nick === this.#appliedName) {
			state.nick = this.#originalNick;
		}
		const input = document.getElementById("netName") as HTMLInputElement | null;
		if (input && this.#appliedName && input.value === this.#appliedName) {
			input.value = this.#originalInput;
		}
		this.#restoreAccountNames();
		this.#appliedName = "";
	}

	#apply(source: string) {
		const name = sanitizeName(source);
		if (!name) {
			this.#restore();
			return;
		}
		this.#ensureNickCommitHook();
		const state = findNetworkState();
		this.#capture(state);

		try {
			localStorage.setItem(STORAGE_KEY, name);
		} catch {}

		if (state) {
			state.nick = name;
			const me = state.me;
			const player = me && state.players?.get?.(me);
			if (player) player.n = name;
		}

		const input = document.getElementById("netName") as HTMLInputElement | null;
		if (input) input.value = name;
		this.#applyAccountNames(name);
		this.#appliedName = name;
	}

	@Bus.Subscribe("tick")
	private onTick(_: TickData) {
		this.#ensureNickCommitHook();
		const source = String(this.#nameSetting.value() ?? "");
		if (source !== this.#lastSource) {
			this.#lastSource = source;
			this.#apply(source);
			return;
		}
		if (!this.#appliedName) return;

		// Apply again once the live room state becomes available or gets reset by the game.
		const state = findNetworkState();
		if (state && state.nick !== this.#appliedName) {
			this.#apply(source);
			return;
		}
		this.#applyAccountNames(this.#appliedName);
	}

	protected onEnable(): void {
		this.#lastSource = undefined;
		this.#capturedStorage = false;
		this.#capturedNick = false;
		this.#ensureNickCommitHook();
	}

	protected onDisable(): void {
		this.#restore();
		if (this.#nickFn && this.#wrappedNickCommit && w[this.#nickFn.name] === this.#wrappedNickCommit) {
			try {
				w[this.#nickFn.name] = this.#originalNickCommit;
			} catch {}
		}
		this.#wrappedNickCommit = undefined;
		this.#originalNickCommit = undefined;
		this.#lastSource = undefined;
		this.#capturedStorage = false;
		this.#capturedNick = false;
	}

	getTag(): string {
		return this.#appliedName || sanitizeName(String(this.#nameSetting.value() ?? ""));
	}
}
