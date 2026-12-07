import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "./refs/game";

export type Target = [sid: string, p: any];

/** note: only works for blocksRoom-based gamemodes */
export default function findTargets(range: number) {
	const localPos = game.player.localPosition;
	const targets: Target[] = [];
	for (const remote of room.remotes) {
		const [,p] = remote;
		const dist = localPos.distance(p);
		if (dist > range) continue;
		targets.push(remote);
	}
	return targets;
}
