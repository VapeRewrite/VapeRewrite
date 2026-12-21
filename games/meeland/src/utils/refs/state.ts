import { expose } from "@vape-rewrite/core";

function getImport() {
	return performance.getEntriesByType("resource").find((x) => {
		const { name } = x;
		return name.includes("meeland.io/assets/state-");
	})?.name;
}
/*literally one export*/
let G: object;
const importReady = new Promise<() => any>(res => {
	const retry = () => {
		const i = getImport();
		if (i === undefined) return setTimeout(retry, 1);
		import(i).then((m) => {
			expose("stateModule", () => m);
			res(m);
		});
	};
	setTimeout(retry, 1);
});
const GReady = importReady.then(m => {
	const state = Object.values(m).find(x => {
		if (x == null || typeof x !== "object") return false;
		/*
		the default obj includes this key on initialization.
		the module itself is literally:
		```js
		var e={modeCoversChat:!1};export{e as t};
		```
		*/
		return Object.keys(x).includes("modeCoversChat");
	}) as object;
	G = state;
	expose("stateObj", () => G);
	return G;
});
export const stateReady = GReady;
const stateRefs = {
	get state() {
		return G;
	}
};
expose("stateRefs", () => stateRefs);
export default stateRefs;
