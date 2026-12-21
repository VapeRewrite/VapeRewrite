/** m/s and m/s² (blocks are 1 m) */
const WALK = 4.3;
const SPRINT = 5.6;
const SNEAK = 1.4;
const SWIM = 2.4;
const FLY = 10.8;
const FLY_SPRINT = 21.6;
// const FLY_V = 8;
// const GRAVITY = 28;
// const JUMP = 8.6;
// const SWIM_UP = 4;
/** in water with C held (sneak; Shift until 05.11.2026) the body sinks to the bottom this fast (m/s), reaching it at SWIM_DOWN_EASE (1/s) */
// const SWIM_DOWN = 6;
// const SWIM_DOWN_EASE = 6;

/** calculates the black magic speed value */
export default function getBaseSpeed(sprinting: boolean, sneaking: boolean, flying = false, swimming = false) {
	let speed: number;
	if (flying) speed = this.sprinting ? FLY_SPRINT : FLY;
	else if (swimming) speed = SWIM;
	else if (sneaking) speed = SNEAK;
	else speed = sprinting ? SPRINT : WALK;
	return speed;
}
