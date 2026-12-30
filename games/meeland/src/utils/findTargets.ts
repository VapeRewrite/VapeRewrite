import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "./refs/game";
import { friendsList } from "@vape-rewrite/core";

export type Target = [sid: string, p: any];

/** note: only works for blocksRoom-based gamemodes */
export default function findTargets(range: number) {
	const localPos = game.player.localPosition;
	const targets: Target[] = [];
	for (const [k, v] of room.characters.chars) {
		if (v.local) continue;
		const dist = localPos.distance(k.localPosition);
		if (dist > range) continue;
		if (friendsList().includes(k.username)) continue;
		targets.push(k);
	}
	return targets;
}
