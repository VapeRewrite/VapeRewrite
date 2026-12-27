import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";

import NormalSub from "./normal";
import ServerSub from "./server";

export default class Fly extends Mod {
	public name = "Fly";
	public category = Category.BLATANT;

	public normalSub = new NormalSub(this, "Normal");
	public serverSub = new ServerSub(this, "Server");
	private modesGroup = this.createSubmoduleGroup("Modes", [this.normalSub, this.serverSub]);

	public verticalSetting = this.createSliderSetting(
		"Vertical",
		1,
		0.05,
		100,
		0.01,
		() => this.modesGroup.value() === "Normal",
	);
}
