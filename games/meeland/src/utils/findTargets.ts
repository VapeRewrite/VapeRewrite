import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import game from "./refs/game";
import { friendsList } from "@vape-rewrite/core";

export type Target = [sid: string, p: any];

/** note: only works for blocksRoom-based gamemodes */
export default function findTargets(range: number) {
	const localPos = game.player.localPosition;
	const targets: Target[] = [];
	for (const remote of room.remotes) {
		const [sid, p] = remote;
		const dist = localPos.distance(p);
		if (dist > range) continue;
		const chr = Array.from(room.characters.chars.keys()).find(x => x.sessionId === sid);
		if (chr && friendsList().includes(chr.username)) continue;
		targets.push(remote);
	}
	return targets;
}
