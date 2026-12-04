// https://meeland.io/assets/create-app-{...}.js

import { expose } from "@vape-rewrite/core";

// I'll just use unsafeWindow.app :skull:
/*var ne = null; // application variable (not exported)
function re(e) { // set application (not exported)
    ne = e
}
function ie() { // get application (exported)
    return ne
}*/
// let getApplication: () => any;
// const importReady = new Promise<() => any>(res => {
// 	const retry = () => {
// 		const i = getImport();
// 		if (i === undefined) return setTimeout(retry, 1);
// 		import(i).then((m) => {
// 			expose("createAppModule", () => m);
// 			res(m);
// 		});
// 	};
// 	setTimeout(retry, 1);
// });
// const getApplicationReady = importReady.then(m => {
// 	const getAppl = Object.values(m).filter(x => {
// 		if (x == null || typeof x !== "function") return false;
// 		if (x.length !== 0) return false;
// 		const code = x.toString();
// 		const isCandidate = code.startsWith(`function ${x.name}(){return `) && code.endsWith("}");
// 		if (isCandidate) console.log("getApplication candidate:", x);
// 		else return false;
// 		const result = x();
// 		console.log("candidate", x, "returned:", result);
// 		if (result === null) {
// 			// some times, the return value can be null.
// 			// in this case,
// 			// we'll a few milliseconds for it to not be `null` and check it again.
// 			// if there's still multiple, we'll just use unsafeWindow.app.
// 			return true;
// 		}
// 		return result != null && typeof result === "object" && "frameRequestId" in result;
// 	})[0] as () => any;
// 	getApplication = getAppl;
// 	expose("getApplication", () => getApplication);
// 	return getApplication;
// });
export const playcanvasReady = new Promise<any>(res => {
	const app = unsafeWindow.app;
	if (app == null) {
		let intv;
		intv = setInterval(() => {
			const app = unsafeWindow.app;
			if (app != null) {
				clearInterval(intv);
				res(app);
			}
		}, 1e3);
		return;
	}
	res(app);
});
const playcanvasRefs = {
	get application() {
		return unsafeWindow.app;
	}
};
expose("playcanvasRefs", () => playcanvasRefs);
export default playcanvasRefs;
