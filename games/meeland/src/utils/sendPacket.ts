import playcanvasRefs from "./refs/playcanvas";

export default function sendPacket(id: string, data: unknown) {
	playcanvasRefs.application.fire("NetworkManager:Send", id, data);
}

export function sendSilently(id: string, data: unknown) {

}
