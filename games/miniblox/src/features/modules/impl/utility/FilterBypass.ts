import type { CancelableWrapper } from "@vape-rewrite/core";
import type { C2SPacket } from "@wq2/miniblox-sdk";

import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import { Subscribe } from "@/event/Bus";

const RLI = "\u2067";
const PDI = "\u2069";

export default class FilterBypass extends Mod {
	public name = "FilterBypass";
	category = Category.UTILITY;

	@Subscribe("sendPacket")
	public editMessage(pkt: CancelableWrapper<C2SPacket>) {
		if (!("text" in pkt.data)) return;

		let value = String(pkt.data.text ?? "");
		if (value && !value.startsWith("/") && !value.startsWith(RLI)) {
			value = RLI + value + PDI;
		}
		pkt.data.text = value;
	}
}
