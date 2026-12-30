import Bus from "@/Bus";
import game from "@/utils/refs/game";
import { Category, Mod } from "@vape-rewrite/core";

interface ChamMaterial {
	depthTest: boolean;
	clone(): ChamMaterial;
}

interface ChamMesh {
	isMesh?: boolean;
	material?: ChamMaterial | ChamMaterial[];
	renderOrder: number;
	children?: ChamMesh[];
}

interface SavedMesh {
	origMaterial: ChamMaterial | ChamMaterial[];
	origRenderOrder: number;
}

const savedMeshes = new Map<ChamMesh, SavedMesh>();

function chamMaterial(mat: ChamMaterial): ChamMaterial {
	// Clone so we never touch the game's shared/cached materials.
	const clone = mat.clone();
	clone.depthTest = false;
	return clone;
}

export default class Chams extends Mod {
	name = "Chams";
	category = Category.RENDER;

	#selfSetting = this.createToggleSetting("Self", false);

	get #self() {
		return this.#selfSetting.value();
	}

	#update() {
		const players = game.players;
		if (!players) return;

		const self = game.player;
		const desired = new Set<ChamMesh>();

		const collectObject = (obj: ChamMesh | null | undefined) => {
			if (!obj) return;
			if (obj.material) {
				if (obj.isMesh !== false) desired.add(obj);
			}
			if (Array.isArray(obj.children)) {
				for (const child of obj.children) collectObject(child);
			}
		};

		for (const player of players.values()) {
			if (player === self && !this.#self) continue;
			collectObject(player.activeModel?.obj as ChamMesh | null | undefined);
			collectObject(player.obj as ChamMesh | null | undefined);
		}

		// Restore meshes that are no longer targeted (player left, model swapped, etc.)
		for (const [mesh, saved] of savedMeshes) {
			if (desired.has(mesh)) continue;
			mesh.material = saved.origMaterial;
			mesh.renderOrder = saved.origRenderOrder;
			savedMeshes.delete(mesh);
		}

		for (const mesh of desired) {
			if (!savedMeshes.has(mesh)) {
				const origMaterial = mesh.material!;
				savedMeshes.set(mesh, {
					origMaterial,
					origRenderOrder: mesh.renderOrder,
				});
				mesh.material = Array.isArray(origMaterial)
					? origMaterial.map(chamMaterial)
					: chamMaterial(origMaterial);
			}
			mesh.renderOrder = 999;
		}
	}

	#restore() {
		for (const [mesh, saved] of savedMeshes) {
			mesh.material = saved.origMaterial;
			mesh.renderOrder = saved.origRenderOrder;
		}
		savedMeshes.clear();
	}

	@Bus.Subscribe("playerTick")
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
