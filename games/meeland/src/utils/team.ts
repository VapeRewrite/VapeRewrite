import { blocksRoom as room } from "@/hooks/blocksRoomHook";

const BED_FIRST = 1470;
// BED_COLORS indices of the BedWars teams, in team order (red, blue, lime, yellow, cyan, white, pink, gray)
const BED_TEAM_COLORS = [14, 11, 5, 4, 9, 0, 6, 7];

/** BedWars team index (0..7) for a session, or -1 when unknown / not in a team. */
export function teamOf(sessionId: string): number {
	if (room.mode !== "BedWars" || !sessionId) return -1;
	const teams = room.bw?.state?.teams;
	if (Array.isArray(teams)) {
		for (let ti = 0; ti < teams.length; ti++) {
			const members = teams[ti];
			if (Array.isArray(members) && members.some((m: any) => m?.[0] === sessionId)) return ti;
		}
	}
	// characters.dyes is the client's copy of bw.state.teams (BedWarsBase.paint -> setDye)
	const dye = room.characters?.dyes?.get(sessionId);
	return Number.isInteger(dye) && dye >= 0 ? dye : -1;
}

/** The local player's BedWars team index (0..7), or -1 outside BedWars / before teams are assigned. */
export function ownTeam(): number {
	if (room.mode !== "BedWars") return -1;
	const bw = room.bw;
	const team = bw?.team;
	if (Number.isInteger(team) && team >= 0) return team;
	const sid = bw?.mySid?.() || room.room?.sessionId || (globalThis as any).GameGlobals?.sessionId || "";
	return sid ? teamOf(sid) : -1;
}

export function isTeammate(sessionId: string): boolean {
	const mine = ownTeam();
	if (mine < 0) return false;
	const theirs = teamOf(sessionId);
	return theirs >= 0 && theirs === mine;
}

/** BedWars team index (0..7) of a furniture bed's colour, or -1 for non-team colours / non-bed ids. */
export function bedTeam(id: number): number {
	if (id < BED_FIRST || id >= BED_FIRST + 16 * 8) return -1;
	const color = Math.floor((id - BED_FIRST) / 8);
	return BED_TEAM_COLORS.indexOf(color);
}

/** Whether a bed block is the local player's own team bed. */
export function isOwnBed(id: number): boolean {
	const mine = ownTeam();
	return mine >= 0 && bedTeam(id) === mine;
}
