import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import { Action, type PacketOutcome } from "@/utils/network/packetQueueManager";

export default class FakeLag extends Mod {
	public name = "FakeLag";
	// you can config FakeLag to be legit-looking.
	public category = Category.UTILITY;

	@Bus.Subscribe("queueC2SPacket") // TODO
	private handleQueue<X>(outcome: PacketOutcome<X>) {
		outcome.action = Action.QUEUE;
	}
}
