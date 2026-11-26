import type { GameMode } from "./mode";
import type Movement from "./movement";

import CTF from "../modes/CTF";
// import Deathmatch from "../modes/Deathmatch";
import KOTH from "../modes/KOTH";
import { GameModeID } from "./modeID";

export interface GameModeOptions {
	movement: Movement;
	get maxDistance(): number;
	notify: (message: string, type?: "info" | "warning" | "alert") => void;
}

export function createGameMode(id: number, options: GameModeOptions): GameMode | null {
	switch (id) {
		case GameModeID.CTF:
		case GameModeID.CTFBowsOnly:
			return new CTF(options);

		// case GameModeID.TDM:
		// case GameModeID.TDMBowsOnly:
		// case GameModeID.FFA:
		// case GameModeID.GunGame:
		// case GameModeID.MeleeOnly:
		// case GameModeID.FFABowsOnly:
		// 	return new Deathmatch(options);

		case GameModeID.KOTH:
			return new KOTH(options);

		// Team Elimination isn't necessarily TDM.
		case GameModeID.TeamElimination:
		default:
			return null;
	}
}
