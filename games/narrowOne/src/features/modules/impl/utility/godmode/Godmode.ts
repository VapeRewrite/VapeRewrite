/**
 * A GodMode...
 * Doesn't really work well on CTF,
 * since they check if the player is actually alive before letting them grab the flag...
 * but grabbing it before dying and then trying to grab it again since it dropped works..?
 * great anticheat.
 * anyway, everything else works normally as you'd expect with it
 * (using the bow, moving, melee probably also, etc.).
 * haven't tested the King of The Hill game mode yet,
 * but it'll probably work since the server probably doesn't check there...
 * @module
 */
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import HookMode from "./methods/Hook";
import TrollMode from "./methods/Troll";

export class GodMode extends Mod {
	name = "GodMode";
	category = Category.UTILITY;
	#_mode = this.createSubmoduleGroup("Mode", [new TrollMode(this, "Fake Die"), new HookMode(this, "Hook")]);
}
const INSTANCE = new GodMode;
export default INSTANCE;
