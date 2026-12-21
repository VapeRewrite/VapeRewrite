import { SimpleVec2 } from "@vape-rewrite/core";
import isKeyDown from "../input/key";
import { blocksRoom } from "@/hooks/blocksRoomHook";
import stateRefs from "../refs/state";

export default function getMovementDirection() {
	let ix = 0, iz = 0;
	if (stateRefs.state.isMobile) {
		const t = this.pc.touchInput;
		ix = -(t.x || 0);
		iz = -(t.z || 0);
	} else {
		if (isKeyDown("KeyW") || isKeyDown("KeyUp")) iz += 1;
		if (isKeyDown("KeyS") || isKeyDown("KeyDown")) iz -= 1;
		if (isKeyDown("KeyD") || isKeyDown("KeyRight")) ix += 1;
		if (isKeyDown("KeyA") || isKeyDown("KeyLeft")) ix -= 1;
	}
	const yr = blocksRoom.controller.yaw * Math.PI / 180;

	const fx = Math.sin(yr);
	const fz = Math.cos(yr);

	const rx = -fz;
	const rz = fx;

	let dirX = fx * iz + rx * ix;
	let dirZ = fz * iz + rz * ix;

	const len = Math.hypot(dirX, dirZ);

	if (len > 1) {
		dirX /= len;
		dirZ /= len;
	}
	return new SimpleVec2(dirX, dirZ);
}
