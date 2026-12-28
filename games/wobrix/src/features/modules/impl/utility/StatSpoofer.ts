import { Category, Mod } from "@vape-rewrite/core";

const w = (unsafeWindow ?? window) as any;

type NumberField = {
	key: string;
	toggle: { value(): boolean };
	value: { value(): number };
};

/**
 * Rewrites the `summary` object of outgoing match-submission requests:
 * `POST /api/anon-end` (guest/anon board) and `POST /api/match-end`
 * (logged-in account stats). The game builds summary fields client-side from
 * match state, so modifying the request body lets every stat be chosen before
 * the server receives it.
 */
export default class StatSpoofer extends Mod {
	name = "StatSpoofer";
	category = Category.UTILITY;

	#spoofMatchEnd = this.createToggleSetting("Spoof match-end (logged in)", true);

	// Core numeric stats default to on with a strong preset, matching the
	// immediate-spoof style of the rivals-shooter StatSpoofer.
	#killsToggle = this.createToggleSetting("Spoof Kills", true);
	#kills = this.createSliderSetting("Kills", 100, 0, 1000, 1, () =>
		this.#killsToggle.value(),
	);

	#deathsToggle = this.createToggleSetting("Spoof Deaths", true);
	#deaths = this.createSliderSetting("Deaths", 0, 0, 1000, 1, () =>
		this.#deathsToggle.value(),
	);

	#assistsToggle = this.createToggleSetting("Spoof Assists", true);
	#assists = this.createSliderSetting("Assists", 50, 0, 1000, 1, () =>
		this.#assistsToggle.value(),
	);

	#headshotsToggle = this.createToggleSetting("Spoof Headshots", true);
	#headshots = this.createSliderSetting("Headshots", 100, 0, 1000, 1, () =>
		this.#headshotsToggle.value(),
	);

	#shotsToggle = this.createToggleSetting("Spoof Shots", true);
	#shots = this.createSliderSetting("Shots", 100, 0, 100000, 1, () =>
		this.#shotsToggle.value(),
	);

	#hitsToggle = this.createToggleSetting("Spoof Hits", true);
	#hits = this.createSliderSetting("Hits", 100, 0, 100000, 1, () =>
		this.#hitsToggle.value(),
	);

	#scoreToggle = this.createToggleSetting("Spoof Score", true);
	#score = this.createSliderSetting("Score", 100000, 0, 10000000, 1, () =>
		this.#scoreToggle.value(),
	);

	#streakToggle = this.createToggleSetting("Spoof Best Streak", true);
	#streak = this.createSliderSetting("Best Streak", 100, 0, 1000, 1, () =>
		this.#streakToggle.value(),
	);

	#capturesToggle = this.createToggleSetting("Spoof Captures", true);
	#captures = this.createSliderSetting("Captures", 100, 0, 1000, 1, () =>
		this.#capturesToggle.value(),
	);

	#rankToggle = this.createToggleSetting("Spoof Rank", true);
	#rank = this.createSliderSetting("Rank", 1, 0, 100, 1, () =>
		this.#rankToggle.value(),
	);

	#durationToggle = this.createToggleSetting("Spoof Duration", true);
	#duration = this.createSliderSetting("Duration (seconds)", 600, 0, 86400, 1, () =>
		this.#durationToggle.value(),
	);

	#loadoutToggle = this.createToggleSetting("Spoof Loadout Index", false);
	#loadout = this.createSliderSetting("Loadout Index", 0, 0, 20, 1, () =>
		this.#loadoutToggle.value(),
	);

	#mapOverride = this.createTextBoxSetting(
		"Map Override (blank = keep)",
		"",
		"docks",
	);
	#modeOverride = this.createDropdownSetting(
		"Mode Override",
		["keep", "tdm", "dom", "ffa", "ctf", "hp", "kc"],
		"keep",
	);
	#resultOverride = this.createDropdownSetting(
		"Result Override",
		["keep", "win", "loss", "draw", "quit"],
		"keep",
	);
	#onlineOverride = this.createDropdownSetting("Online Override", ["keep", "true", "false"], "keep");
	#dailyOverride = this.createDropdownSetting("Daily Override", ["keep", "true", "false"], "keep");
	#outfitOverride = this.createTextBoxSetting(
		"Outfit Override (blank = keep)",
		"",
		"assault",
	);
	#extraJson = this.createTextBoxSetting(
		"Extra Summary JSON",
		"",
		'{"boost":{"weapons":{"m4":1000}}}',
	);

	#originalFetch: Function | undefined;
	#fetchWrapper: Function | undefined;

	protected onEnable(): void {
		this.#patchFetch();
	}

	protected onDisable(): void {
		this.#restoreFetch();
	}

	#patchFetch() {
		if (this.#fetchWrapper) return;
		const original = w.fetch;
		if (typeof original !== "function") return;
		const self = this;
		const wrapper = function (this: any, ...args: any[]) {
			const rewritten = self.#rewriteFetchArgs(args);
			return Reflect.apply(original, this ?? w, rewritten);
		};
		this.#originalFetch = original;
		this.#fetchWrapper = wrapper;
		w.fetch = wrapper;
	}

	#restoreFetch() {
		if (this.#fetchWrapper && w.fetch === this.#fetchWrapper) {
			w.fetch = this.#originalFetch;
		}
		this.#originalFetch = undefined;
		this.#fetchWrapper = undefined;
	}

	#isTargetUrl(url: string): boolean {
		const path = url.split(/[?#]/, 1)[0];
		if (/\/api\/anon-end$/.test(path)) return true;
		return this.#spoofMatchEnd.value() && /\/api\/match-end$/.test(path);
	}

	#rewriteFetchArgs(args: any[]): any[] {
		const input = args[0];
		const init = args[1];
		let url = "";
		if (typeof input === "string") url = input;
		else if (typeof URL !== "undefined" && input instanceof URL) url = input.href;
		else if (input && typeof input === "object" && typeof input.url === "string") {
			url = input.url;
		}
		if (!url || !this.#isTargetUrl(url)) return args;

		const method = String(init?.method || (input && typeof input === "object" ? input.method : "") || "GET").toUpperCase();
		if (method !== "POST") return args;

		const body = init?.body;
		if (typeof body !== "string") return args;

		let payload: any;
		try {
			payload = JSON.parse(body);
		} catch {
			return args;
		}
		const summary = payload?.summary;
		if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
			return args;
		}

		this.#applySummary(summary);
		const nextInit = { ...(init || {}), body: JSON.stringify(payload) };
		const nextArgs = [...args];
		nextArgs[1] = nextInit;
		return nextArgs;
	}

	#applySummary(summary: Record<string, any>) {
		const numbers: NumberField[] = [
			{ key: "kills", toggle: this.#killsToggle, value: this.#kills },
			{ key: "deaths", toggle: this.#deathsToggle, value: this.#deaths },
			{ key: "assists", toggle: this.#assistsToggle, value: this.#assists },
			{ key: "headshots", toggle: this.#headshotsToggle, value: this.#headshots },
			{ key: "shots", toggle: this.#shotsToggle, value: this.#shots },
			{ key: "hits", toggle: this.#hitsToggle, value: this.#hits },
			{ key: "score", toggle: this.#scoreToggle, value: this.#score },
			{ key: "streak", toggle: this.#streakToggle, value: this.#streak },
			{ key: "captures", toggle: this.#capturesToggle, value: this.#captures },
			{ key: "rank", toggle: this.#rankToggle, value: this.#rank },
			{ key: "duration", toggle: this.#durationToggle, value: this.#duration },
			{ key: "loadout", toggle: this.#loadoutToggle, value: this.#loadout },
		];
		for (const field of numbers) {
			if (field.toggle.value()) summary[field.key] = Math.max(0, Math.round(field.value.value()));
		}

		const map = this.#mapOverride.value();
		if (map.trim() !== "") summary.map = map;

		const mode = this.#modeOverride.value();
		if (mode !== "keep") summary.mode = mode;

		const result = this.#resultOverride.value();
		if (result !== "keep") summary.result = result;

		const online = this.#onlineOverride.value();
		if (online !== "keep") summary.online = online === "true";

		const daily = this.#dailyOverride.value();
		if (daily !== "keep") summary.daily = daily === "true";

		const outfit = this.#outfitOverride.value();
		if (outfit.trim() !== "") summary.outfit = outfit;

		const extra = this.#extraJson.value().trim();
		if (extra !== "") {
			try {
				const override = JSON.parse(extra);
				if (override && typeof override === "object" && !Array.isArray(override)) {
					Object.assign(summary, override);
				}
			} catch {}
		}
	}
}
