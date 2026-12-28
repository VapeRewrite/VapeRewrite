import { findMovementFunction } from "@/utils/discover";

export let ready: Promise<void>;

export default function hook(): Promise<void> {
	return new Promise<void>((resolve) => {
		const check = () => {
			if (findMovementFunction()) resolve();
			else setTimeout(check, 300);
		};
		check();
	});
}

ready = hook();
