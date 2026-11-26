import type { Vector3 } from "three";

export interface GameModeContext {
	notify(message: string, type?: "info" | "warning" | "alert"): void;
	get maxDist(): number;
	getMovementDestination(): Vector3 | null;
}
