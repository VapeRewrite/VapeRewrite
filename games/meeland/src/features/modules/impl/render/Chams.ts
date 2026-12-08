import Bus from "@/Bus";
import { ready, blocksRoom as room } from "@/hooks/blocksRoomHook";
import { Category } from "@vape-rewrite/core";
import { Mod } from "@vape-rewrite/core";
import type { ShaderMaterial } from "three";

const savedMats: { depthTest: boolean; _three: ShaderMaterial; }[] = [];

export default class Chams extends Mod {
	public name = "Chams";
	public category = Category.RENDER;

	#forSelfS = this.createToggleSetting("Self", false);

	get #forSelf() {
		return this.#forSelfS.value();
	}

	#restore() {
		for (const mat of savedMats) {
			if (mat.depthTest || mat._three.depthTest) continue;
			mat.depthTest = true;
			mat._three.depthTest = true;
		}
		savedMats.length = 0;
	}

	protected onDisable() {
		if (room) this.#restore(); // if there's no room, then changes wouldn't apply... duh
	}

	#hook(room: any) {
		if (savedMats.length > 0) {
			this.#restore();
		}
		for (const c of Array.from(room.characters.chars.values())) {
			if (c.local && !this.#forSelf) continue;
			const mmats: { depthTest: boolean; _three: ShaderMaterial; }[] = c
				.skins
				._children
				.flatMap(x => x.render._meshInstances)
				.map(x => x.material);
			for (const mat of mmats) {
				if (!mat.depthTest) continue;
				mat.depthTest = false;
				mat._three.depthTest = false;
				savedMats.push(mat);
			}
		}
	}

	@Bus.Subscribe("blocksRoom")
	private hook(room: any) {
		this.#hook(room);
	}

	protected onEnable(): void {
		// if there's already a room,
		// then it'd be called by the `blocksRoom` event handler.
		if (room) this.#hook(room);
	}
}
