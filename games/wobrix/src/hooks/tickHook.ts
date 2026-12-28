import Bus from "@/Bus";

const w = (unsafeWindow ?? window) as any;
let last = performance.now();

function frame(now: number) {
	const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
	last = now;
	Bus.emit("tick", { dt, now });
	w.requestAnimationFrame(frame);
}

w.requestAnimationFrame(frame);
