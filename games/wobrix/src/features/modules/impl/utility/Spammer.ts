import { Category, Mod } from "@vape-rewrite/core";

import Bus from "@/Bus";
import type { TickData } from "@/events";
import { findChatSendFunction } from "@/utils/discover";

export default class Spammer extends Mod {
	name = "Spammer";
	category = Category.UTILITY;

	readonly #messageSetting = this.createTextBoxSetting("Message", "Vape Rewrite on top");
	readonly #intervalSetting = this.createSliderSetting("Interval", 1, 0.1, 30, 0.1);

	#acc = 0;

	protected onEnable(): void {
		this.#acc = this.#intervalSetting.value();
	}

	protected onDisable(): void {
		this.#acc = 0;
	}

	@Bus.Subscribe("tick")
	private onTick({ dt }: TickData) {
		if (!Number.isFinite(dt) || dt <= 0) return;
		const message = this.#messageSetting.value().trim();
		if (!message) return;

		const interval = Math.max(0.1, this.#intervalSetting.value());
		this.#acc += dt;
		if (this.#acc < interval) return;
		this.#acc %= interval;

		const chat = findChatSendFunction();
		if (!chat) return;
		try {
			const w = (unsafeWindow ?? window) as any;
			const target = typeof w[chat.name] === "function" ? w[chat.name] : chat.fn;
			Reflect.apply(target, w, [message]);
		} catch {}
	}

	getTag(): string {
		return `${this.#intervalSetting.value()}s`;
	}
}
