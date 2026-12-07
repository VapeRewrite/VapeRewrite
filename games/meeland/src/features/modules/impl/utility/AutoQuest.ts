/**
 * Automatically claims quests,
 * and uses the 2x ad option (but without actually doing ads)
 * @module
 */
import { blocksRoom as room } from "@/hooks/blocksRoomHook";
import { playcanvasReady } from "@/utils/refs/playcanvas";
import sendPacket from "@/utils/sendPacket";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

/** extracted from the game, bedwars-menu.js line 479 in buildQuests. */
const QUEST_SETS = ["daily", "weekly"];

/** 3 quests max in each set */
const TOTAL_QUESTS = 3 * QUEST_SETS.length;

interface Quest {
	/** claimed */
	c: number;
	id: string;
	kind: string;
	/**
	* amount / required.
	* for a quest to be completed, `q.p >= q.n` must be satisfied
	*/
	n: number;
	/** progress (what the player has currently) */
	p: number;
	/** don't know what this is for */
	r: number;
	/** Reward (stars) */
	stars: number;
}

function isQuestCompleted(q: Quest) {
		return q.p >= q.n;
}

function allQuests() {
	const { bw: { menu } } = room;
	const quests: Quest[] = Array.from({ length: TOTAL_QUESTS });
	for (const set of QUEST_SETS) {
		const setQuests: Quest[] = menu.quests(set);
		quests.push(...setQuests);
	}
	return quests;
}

export default class AutoQuest extends Mod {
	public name = "AutoQuest";
	public category = Category.UTILITY;

	#auto2xSetting = this.createToggleSetting("Auto 2x", true);

	get #auto2x() {
		return this.#auto2xSetting.value();
	}

	/** handles a completed quest by redeeming it (the card!!!) */
	#claimQuest(id: string) {
		if (this.#auto2x) return sendPacket("bw.ad", { k: "questx2", w: id });
		sendPacket("bw.claim", { id });
	}

	#handleQuest() {
		for (const quest of allQuests().filter(isQuestCompleted))
			this.#claimQuest(quest.id);
	}

	protected onEnable() {
		playcanvasReady.then(() => {
			this.#handleQuest();
		});
	}
}
