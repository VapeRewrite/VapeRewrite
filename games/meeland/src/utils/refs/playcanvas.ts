// https://meeland.io/assets/create-app-{...}.js

import { createProxy, expose } from "@vape-rewrite/core";

function getImport() {
	return performance.getEntriesByType("resource").find((x) => {
		const { name } = x;
		return name.startsWith("https://meeland.io/assets/create-app-");
	})?.name;
}
/*var ne = null; // application variable (not exported)
function re(e) { // set application (not exported)
    ne = e
}
function ie() { // get application (exported)
    return ne
}*/
let getApplication: () => any;
const importReady = new Promise<() => any>(res => {
	const retry = () => {
		const i = getImport();
		if (i === undefined) return setTimeout(retry, 1);
		import(i).then((m) => {
			expose("createAppModule", () => m);
			res(m);
		});
	};
	setTimeout(retry, 1);
});
const getApplicationReady = importReady.then(m => {
	const getAppl = Object.values(m).find(x => {
		if (x == null || typeof x !== "function") return false;
		if (x.length !== 0) return false;
		const code = x.toString();
		return code.startsWith(`function ${x.name}(){return `) && code.endsWith("}");
	}) as () => any;
	getApplication = getAppl;
	expose("getApplication", () => getApplication);
	return getApplication;
});
export const playcanvasReady = new Promise(res => {
	getApplicationReady.then(ga => {
		const app = ga();
		if (app === null) {
			let intv;
			intv = setInterval(() => {
				const app = ga();
				if (app !== null) {
					clearInterval(intv);
					res(app);
				}
			}, 1e3);
			return;
		}
		res(app);
	})
});
const playcanvasRefs = {
	get application() {
		return getApplication();
	}
};
expose("playcanvasRefs", () => playcanvasRefs);
export default playcanvasRefs;
