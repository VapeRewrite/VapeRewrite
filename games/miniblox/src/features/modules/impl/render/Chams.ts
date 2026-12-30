import type { RenderPlayer } from "@wq2/miniblox-sdk";

import { Category, Mod } from "@vape-rewrite/core";

import { Subscribe } from "@/event/Bus";
import Miniblox from "@/utils/refs/miniblox";

interface ChamMaterial {
	depthTest: boolean;
}

interface ChamObject {
	isMesh?: boolean;
	material?: ChamMaterial | ChamMaterial[];
	renderOrder: number;
	children?: ChamObject[];
	nameTag?: ChamObject;
}

const savedMats = new Map<ChamMaterial, boolean>();
const savedObjs = new Map<ChamObject, number>();

export default class Chams extends Mod {
	name = "Chams";
	category = Category.RENDER;

	#update() {
		let world: typeof Miniblox.world;
		try {
			world = Miniblox.world;
		} catch {
			return;
		}
		if (!world) return;

		const desiredMats = new Set<ChamMaterial>();
		const desiredObjs = new Set<ChamObject>();

		const collectObject = (obj: ChamObject | null | undefined) => {
			if (!obj) return;
			if (obj.material) {
				const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
				for (const mat of mats) {
					if (mat && typeof mat.depthTest === "boolean") desiredMats.add(mat);
				}
				if (obj.isMesh !== false) desiredObjs.add(obj);
			}
			if (!Array.isArray(obj.children)) return;
			for (const child of obj.children) {
				// don't draw the name tag through walls
				if (child === obj.nameTag) continue;
				collectObject(child);
			}
		};

		const roots = new Set<RenderPlayer>();

		const entities = world.entities;
		if (entities) {
			for (const entity of entities.values()) {
				if (entity?.mesh) roots.add(entity.mesh);
			}
		}

		const entityMesh = (world as unknown as { entityMesh?: Map<unknown, RenderPlayer> })
			.entityMesh;
		if (entityMesh && typeof entityMesh.values === "function") {
			for (const mesh of entityMesh.values()) {
				if (mesh) roots.add(mesh);
			}
		}

		for (const root of roots) {
			if (!root) continue;
			// Only player-like meshes have this array; skips non-living renderers.
			if (!Array.isArray(root.meshes)) continue;
			collectObject(root as unknown as ChamObject);
		}

		for (const [mat, origDepthTest] of savedMats) {
			if (desiredMats.has(mat)) continue;
			mat.depthTest = origDepthTest;
			savedMats.delete(mat);
		}
		for (const [obj, origRenderOrder] of savedObjs) {
			if (desiredObjs.has(obj)) continue;
			obj.renderOrder = origRenderOrder;
			savedObjs.delete(obj);
		}

		for (const mat of desiredMats) {
			if (!savedMats.has(mat)) savedMats.set(mat, mat.depthTest);
			mat.depthTest = false;
		}
		for (const obj of desiredObjs) {
			if (!savedObjs.has(obj)) savedObjs.set(obj, obj.renderOrder);
			obj.renderOrder = 999;
		}
	}

	#restore() {
		for (const [mat, origDepthTest] of savedMats) mat.depthTest = origDepthTest;
		for (const [obj, origRenderOrder] of savedObjs) obj.renderOrder = origRenderOrder;
		savedMats.clear();
		savedObjs.clear();
	}

	@Subscribe("gameTick")
	private onTick() {
		this.#update();
	}

	protected onEnable(): void {
		this.#update();
	}

	protected onDisable(): void {
		this.#restore();
	}
}
