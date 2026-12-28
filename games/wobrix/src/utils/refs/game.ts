import { expose } from "@vape-rewrite/core";

import { discoverRefs } from "@/utils/discover";
import { getLocalEntity } from "@/hooks/moveHook";

function currentEntities(): any[] {
	const refs = discoverRefs();
	for (const list of refs.entityLists) {
		if (Array.isArray(list) && list.length > 0 && list.some((e) => e && typeof e === "object" && "pos" in e)) {
			return list;
		}
	}
	return refs.entityLists[0] ?? [];
}

const game = {
	/** State object holding match state, mode, time, scores, etc. */
	get matchState(): any | undefined {
		return discoverRefs().matchStates[0];
	},
	/** Every entity in the active match (local player, bots and remote players). */
	get entities(): any[] {
		const state = this.matchState?.state;
		// Outside a live match the entity pool may still hold the previous
		// match's entities; don't expose them as active targets.
		if (state !== undefined && state !== "playing" && state !== "paused") return [];
		return currentEntities();
	},
	/** User settings / keybinds. */
	get settings(): any | undefined {
		return discoverRefs().settings[0];
	},
	get player(): any | undefined {
		const captured = getLocalEntity();
		if (captured) return captured;
		return currentEntities().find((e) => e?.isPlayer && !e.isRemote);
	},
	get enemies(): any[] {
		if (!this.playing) return [];
		const player = this.player;
		const entities = this.entities;
		if (!player || !entities.length) return [];
		return entities.filter((e) => e !== player && e.alive && !e.off && e.team !== player.team);
	},
	get playing(): boolean {
		const state = this.matchState?.state;
		const player = this.player;
		if (state !== undefined) return state === "playing" && !!player?.alive;
		return !!player?.alive;
	},
};

expose("Refs", () => game);

export default game;
