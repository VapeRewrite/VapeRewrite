/**
 * hooks the `updateNetwork` function that replicates your position to everyone else.
 */
import { CancelableWrapper, createProxy } from "@vape-rewrite/core";
import Bus from "@/Bus";
import type { ReportData } from "@/events";

//{ dx: 0, dy: 0, dz: 0, ground: false, sneak: false, step: STEP, hitX: false, hitY: false, hitZ: false, ceiling: false }
let controller, origUpdateNetwork: (now: number) => boolean;

Bus.on("blocksRoom", blocksRoom => {
	controller = blocksRoom.controller;
	origUpdateNetwork = controller.updateNetwork;
	controller.updateNetwork = createProxy(origUpdateNetwork, {
		apply(target, thisArg, argArray: [now: number]) {
			const { cachedPosition } = thisArg;
			thisArg.cachedPosition.copy(thisArg.entity.getPosition());
			const cw = new CancelableWrapper<ReportData>({
				x: cachedPosition.x,
				y: cachedPosition.y,
				z: cachedPosition.z,
				w: thisArg.direction,
				s: thisArg.kcc._simTime,
				f: thisArg.netSync
			});
			if (cw.canceled) return false;
			return Reflect.apply(target, createProxy(thisArg, {
				get(target, p, receiver) {
					switch (p) {
						case "cachedPosition":
							return createProxy(cachedPosition, {
								get(target, p, receiver) {
									switch (p) {
										case "x":
										case "y":
										case "z":
											return cw.data[p];
										default:
											return Reflect.get(target, p, receiver);
									}
								}
							});
						case "direction":
							return cw.data.w;
						case "kcc":
							return createProxy(thisArg.kcc, {
								get(target, p, receiver) {
									if (p === "_simTime") return cw.data.s;
									return Reflect.get(target, p, receiver);
								}
							});
						case "netSync":
							return cw.data.f;
						default:
							return Reflect.get(target, p, receiver);
					}
				}
			}), argArray);
		},
	});
});
