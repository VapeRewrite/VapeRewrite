import { Category, Mod } from "@vape-rewrite/core";

import {
	findChatSendFunction,
	findProfanityFilterFunction,
} from "@/utils/discover";

const RLO = "\u202E";
const w = (unsafeWindow ?? window) as any;

export default class FilterBypass extends Mod {
	name = "FilterBypass";
	category = Category.UTILITY;

	#sendName: string | undefined;
	#sendOriginal: Function | undefined;
	#sendWrapper: Function | undefined;
	#filterName: string | undefined;
	#filterOriginal: Function | undefined;
	#filterWrapper: Function | undefined;

	protected onEnable(): void {
		this.#patchSend();
		this.#patchClientFilter();
	}

	protected onDisable(): void {
		this.#restoreSend();
		this.#restoreClientFilter();
	}

	#patchSend() {
		if (this.#sendWrapper) return;
		const send = findChatSendFunction();
		if (!send) return;
		const original = w[send.name];
		if (typeof original !== "function") return;
		const wrapper = (text: any) => {
			let value = String(text ?? "");
			if (value && !value.startsWith("/") && !value.startsWith(RLO)) {
				// RLO makes the reversed text render in the normal direction while
				// the raw outbound string no longer matches word filters.
				value = RLO + Array.from(value).reverse().join("");
			}
			return Reflect.apply(original, w, [value]);
		};
		this.#sendName = send.name;
		this.#sendOriginal = original;
		this.#sendWrapper = wrapper;
		w[send.name] = wrapper;
	}

	#restoreSend() {
		if (this.#sendName && this.#sendWrapper && w[this.#sendName] === this.#sendWrapper) {
			w[this.#sendName] = this.#sendOriginal;
		}
		this.#sendName = undefined;
		this.#sendOriginal = undefined;
		this.#sendWrapper = undefined;
	}

	#patchClientFilter() {
		if (this.#filterWrapper) return;
		const filter = findProfanityFilterFunction();
		if (!filter) return;
		const original = w[filter.name];
		if (typeof original !== "function") return;
		const wrapper = (text: any) => String(text ?? "");
		this.#filterName = filter.name;
		this.#filterOriginal = original;
		this.#filterWrapper = wrapper;
		w[filter.name] = wrapper;
	}

	#restoreClientFilter() {
		if (
			this.#filterName &&
			this.#filterWrapper &&
			w[this.#filterName] === this.#filterWrapper
		) {
			w[this.#filterName] = this.#filterOriginal;
		}
		this.#filterName = undefined;
		this.#filterOriginal = undefined;
		this.#filterWrapper = undefined;
	}
}
