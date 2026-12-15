import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

const POSTFIX = "_v0.01";
const ACCOUNT_KEYS = ["access_token", "customID", "refresh_token"].map(x => `${x}${POSTFIX}`);

export default class NewAccount extends Mod {
	name = "NewAccount";
	category = Category.UTILITY;

	// TODO: I think this doesn't require a reload in order to change accounts
	#reloadSetting = this.createToggleSetting("AutoReload", false);

	get #reload() {
		return this.#reloadSetting.value();
	}

	protected onEnable(): void {
		if (!confirm("Change accounts?")) return void this.toggleSilently();
		for (const key of ACCOUNT_KEYS) {
			localStorage.removeItem(key);
		}
		this.toggleSilently();
		if (this.#reload) location.reload();
	}
}
