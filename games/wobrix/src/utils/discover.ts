import { findPageFunctions, resolveLexicalGlobals, resolvePageGlobals } from "./page";

const RESERVED = new Set([
	"break", "case", "catch", "class", "const", "continue", "debugger", "default",
	"delete", "do", "else", "export", "extends", "finally", "for", "function", "if",
	"import", "in", "instanceof", "let", "new", "return", "super", "switch", "this",
	"throw", "try", "typeof", "var", "void", "while", "with", "yield", "await",
	"true", "false", "null", "undefined", "NaN", "Infinity",
]);

function identifiersIn(source: string): string[] {
	const ids = new Set<string>();
	const matches = source.match(/[A-Za-z_$][\w$]*/g);
	if (!matches) return [];
	for (const id of matches) {
		if (id.length > 64) continue;
		if (RESERVED.has(id)) continue;
		ids.add(id);
	}
	return [...ids];
}

export interface MovementFunction {
	name: string;
	fn: Function;
	source: string;
}

let cachedMovement: MovementFunction | undefined;

/**
 * The local-player movement step is identified by the movement-specific
 * fields it reads/writes, not by its minified name.
 */
export function findMovementFunction(): MovementFunction | undefined {
	if (cachedMovement) return cachedMovement;
	const required = [".slideCd", ".slideSpd", ".sprintBusyOk", "diveLanded"];
	for (const fn of findPageFunctions()) {
		if (required.every((marker) => fn.source.includes(marker))) {
			cachedMovement = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedEntityTick: MovementFunction | undefined;

/**
 * The per-entity update step (run for bots and remote players every tick).
 * Captured as a fallback source of entities when lexical globals can't be read
 * because of CSP.
 */
export function findEntityTickFunction(): MovementFunction | undefined {
	if (cachedEntityTick) return cachedEntityTick;
	const required = [".isRemote", ".netBot", ".respawnT", ".aggr"];
	for (const fn of findPageFunctions()) {
		if (required.every((marker) => fn.source.includes(marker))) {
			cachedEntityTick = fn;
			return fn;
		}
	}
	return undefined;
}

function looksLikeEntity(value: any): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		value.pos !== null &&
		typeof value.pos === "object" &&
		typeof value.pos.x === "number" &&
		typeof value.pos.y === "number" &&
		typeof value.pos.z === "number" &&
		typeof value.team === "number" &&
		"alive" in value
	);
}

function isEntityList(value: any): boolean {
	if (!Array.isArray(value)) return false;
	if (value.length === 0) return false;
	return value.some(looksLikeEntity);
}

function isMatchState(value: any): boolean {
	return (
		value !== null &&
		(typeof value === "object" || typeof value === "function") &&
		typeof value.state === "string" &&
		typeof value.time === "number" &&
		typeof value.mode === "string"
	);
}

function isSettings(value: any): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		typeof value.sens === "number" &&
		typeof value.fov === "number"
	);
}

/**
 * Entities seen in hooked game calls, with the last time they were ticked.
 * Stale entries expire so entities from a match you left don't keep showing up.
 */
const runtimeEntities = new Map<any, number>();
const RUNTIME_ENTITY_TTL = 750;
let runtimeVersion = 0;
let lastRuntimeLocal: any;

/** Remember an entity seen in a hooked game call (movement / entity tick). */
export function captureRuntimeEntity(value: any): void {
	try {
		if (
			value === null ||
			typeof value !== "object" ||
			typeof value.pos?.x !== "number" ||
			typeof value.pos?.y !== "number" ||
			typeof value.pos?.z !== "number" ||
			!("alive" in value)
		) {
			return;
		}
		if (value.isPlayer) {
			if (lastRuntimeLocal && lastRuntimeLocal !== value) {
				runtimeEntities.clear();
				runtimeVersion++;
			}
			lastRuntimeLocal = value;
		}
		const now = performance.now();
		if (!runtimeEntities.has(value)) {
			if (runtimeEntities.size > 512) runtimeEntities.clear();
			runtimeVersion++;
		}
		runtimeEntities.set(value, now);
	} catch {}
}

/** Drop all captured entities, e.g. when the local player respawns into a new match. */
export function clearRuntimeEntities(): void {
	if (runtimeEntities.size === 0) return;
	runtimeEntities.clear();
	runtimeVersion++;
}

/** Entities ticked recently; entries from a finished/left match expire. */
export function getRuntimeEntities(): any[] {
	const now = performance.now();
	let pruned = false;
	for (const [entity, seenAt] of runtimeEntities) {
		if (now - seenAt > RUNTIME_ENTITY_TTL) {
			runtimeEntities.delete(entity);
			pruned = true;
		}
	}
	if (pruned) runtimeVersion++;
	return [...runtimeEntities.keys()];
}

export interface DiscoveredRefs {
	entityLists: any[][];
	matchStates: any[];
	settings: any[];
	candidateNames: string[];
}

let cached: DiscoveredRefs | undefined;
let lastScan = 0;
let cachedRuntimeVersion = -1;

function collectSourceCandidates(): string[] {
	const ids = new Set<string>();
	// Movement step references the match state and many player fields.
	const movement = findMovementFunction();
	if (movement) identifiersIn(movement.source).forEach((id) => ids.add(id));

	// Aim-target search / ray shooting loop over the entity array and touch
	// alive/team/position fields. Collect identifiers from those too.
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		const isAimSearch =
			s.includes("Math.acos") && s.includes("Math.asin") && s.includes(".alive");
		const isEntityUser =
			s.includes(".alive") &&
			s.includes(".isPlayer") &&
			s.includes(".team") &&
			s.includes(".pos");
		if (!isAimSearch && !isEntityUser) continue;
		identifiersIn(s).forEach((id) => ids.add(id));
	}
	return [...ids];
}

/**
 * Scan the page for game state objects. Safe to call repeatedly while the
 * match is still initializing; results are refreshed if nothing was found.
 */
export function discoverRefs(force = false): DiscoveredRefs {
	const now = performance.now();
	// Refresh/prune the runtime set on every call so old-match entities expire.
	const runtimeNow = getRuntimeEntities();
	if (
		!force &&
		cached &&
		now - lastScan < 1000 &&
		cachedRuntimeVersion === runtimeVersion
	) {
		return cached;
	}

	const candidateNames = collectSourceCandidates();
	let entityLists: any[][] = [];
	let matchStates: any[] = [];
	let settings: any[] = [];

	// 1. Window-attached / page-evaluated globals (full game state when the
	//    page permits evaluation; matches/settings are optional).
	const globals = resolvePageGlobals(candidateNames);
	const unrecognized: string[] = [];
	const collect = (value: any): boolean => {
		try {
			if (Array.isArray(value) && isEntityList(value)) {
				entityLists.push(value);
				return true;
			}
			if (isMatchState(value)) {
				matchStates.push(value);
				return true;
			}
			if (isSettings(value)) {
				settings.push(value);
				return true;
			}
		} catch {}
		return false;
	};
	for (const [name, value] of globals) {
		if (!collect(value)) unrecognized.push(name);
	}
	// A window property with the same minified name can shadow the real
	// top-level lexical binding (e.g. window.T0 is a function while the match
	// state is a lexical `const T0`). Try the lexical scope for those names.
	if (unrecognized.length > 0) {
		for (const value of resolveLexicalGlobals(unrecognized).values()) collect(value);
	}

	// 2. Runtime-captured entities from hooked calls. Works even under a strict
	//    CSP where the lexical globals holding the canonical list are unreadable.
	if (runtimeNow.length > 0) entityLists.push(runtimeNow);

	if (matchStates.length === 0 && cached) matchStates = cached.matchStates;
	if (settings.length === 0 && cached) settings = cached.settings;

	cached = { entityLists, matchStates, settings, candidateNames };
	lastScan = now;
	cachedRuntimeVersion = runtimeVersion;
	return cached;
}

export function invalidateDiscovery(): void {
	cached = undefined;
}

let cachedChatSend: MovementFunction | undefined;

/** Page function that sanitizes and sends a chat message. */
export function findChatSendFunction(): MovementFunction | undefined {
	if (cachedChatSend) return cachedChatSend;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (s.includes('t:"chat",x:') && s.includes(".joined") && s.includes('.role==="off"')) {
			cachedChatSend = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedDropTick: MovementFunction | undefined;

/** Per-frame update of dropped weapons lying on the ground. */
export function findDropTickFunction(): MovementFunction | undefined {
	if (cachedDropTick) return cachedDropTick;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".landed") &&
			s.includes(".landT") &&
			s.includes(".spin") &&
			s.includes("slerpQuaternions")
		) {
			cachedDropTick = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedWeaponSwitch: MovementFunction | undefined;

/** Switches the entity to a slot index in its weapon loadout. */
export function findWeaponSwitchFunction(): MovementFunction | undefined {
	if (cachedWeaponSwitch) return cachedWeaponSwitch;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".switchTo=") &&
			s.includes(".switching=") &&
			s.includes(".reload=null") &&
			s.includes(".autoReload=0") &&
			s.includes(".slots.length") &&
			!s.includes(".knifeOut=false")
		) {
			cachedWeaponSwitch = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedPickupWeapon: MovementFunction | undefined;

/** Swaps the current weapon for the dropped weapon selected by the game. */
export function findPickupWeaponFunction(): MovementFunction | undefined {
	if (cachedPickupWeapon) return cachedPickupWeapon;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".knifeOut=false") &&
			s.includes('"pickup"') &&
			s.includes(".readyAt") &&
			s.includes(".switchTo=")
		) {
			cachedPickupWeapon = fn;
			return fn;
		}
	}
	return undefined;
}

/** Dropped weapons seen during the ground-drop update tick. */
const runtimeDrops = new Map<any, number>();
const RUNTIME_DROP_TTL = 750;

export function captureRuntimeDrop(drop: any): void {
	try {
		if (
			drop === null ||
			typeof drop !== "object" ||
			!drop.def ||
			!drop.obj?.position ||
			typeof drop.mag !== "number" ||
			typeof drop.reserve !== "number"
		) {
			return;
		}
		runtimeDrops.set(drop, performance.now());
	} catch {}
}

export function getRuntimeDrops(): any[] {
	const now = performance.now();
	for (const [drop, seenAt] of runtimeDrops) {
		if (now - seenAt > RUNTIME_DROP_TTL) runtimeDrops.delete(drop);
	}
	return [...runtimeDrops.keys()];
}

let cachedRay: MovementFunction | undefined;

/** Hitscan raycast: traces the world/entities and reports damage/hit events. */
export function findRayFunction(): MovementFunction | undefined {
	if (cachedRay) return cachedRay;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('"ray"') &&
			s.includes("flesh:") &&
			s.includes(".range[0]") &&
			s.includes(".range[1]")
		) {
			cachedRay = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedReload: MovementFunction | undefined;

/** Starts a reload for the current weapon slot. */
export function findReloadFunction(): MovementFunction | undefined {
	if (cachedReload) return cachedReload;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("shellStart") &&
			s.includes("reloadEmpty") &&
			s.includes("magout") &&
			s.includes("magin")
		) {
			cachedReload = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedSnapshot: MovementFunction | undefined;

/** Builds the local/remote player state snapshot sent in `p`/`ps` packets. */
export function findStateSnapshotFunction(): MovementFunction | undefined {
	if (cachedSnapshot) return cachedSnapshot;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		// Match the snapshot payload shape using stable object fields, not minified local names.
		if (
			s.includes("ts:Math.round(") &&
			s.includes(".prone?3:") &&
			s.includes(".sprinting?1:0") &&
			s.includes(".alive?1:0") &&
			s.includes(".climbU")
		) {
			cachedSnapshot = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedSpread: MovementFunction | undefined;

/** Computes the current weapon spread value. */
export function findSpreadFunction(): MovementFunction | undefined {
	if (cachedSpread) return cachedSpread;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".moveSpread") &&
			s.includes(".spread[0]") &&
			s.includes(".bipod") &&
			s.includes(".scope") &&
			s.includes(".onGround")
		) {
			cachedSpread = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedRecoil: MovementFunction | undefined;

/** Computes per-shot recoil `{ kv, kh }` for a shooter/weapon. */
export function findRecoilFunction(): MovementFunction | undefined {
	if (cachedRecoil) return cachedRecoil;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('pattern==="climb"') &&
			s.includes('pattern==="smg"') &&
			s.includes(".recoil") &&
			s.includes(".bipod")
		) {
			cachedRecoil = fn;
			return fn;
		}
	}
	return undefined;
}

/** Builds an effective weapon definition from a base weapon and attachment list. */
export function findAttachmentStatsFunction(): MovementFunction | undefined {
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("tubeAdd:0") &&
			s.includes(".dmg=base.dmg.map") &&
			s.includes(".move=base.move*o.mob") &&
			s.includes(".flags=")
		) {
			return fn;
		}
	}
	return undefined;
}

let cachedProfanityFilter: MovementFunction | undefined;

/** Client-side profanity filter that masks chat words with asterisks. */
export function findProfanityFilterFunction(): MovementFunction | undefined {
	if (cachedProfanityFilter) return cachedProfanityFilter;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".chatIn.test") &&
			s.includes(".chatWord.test") &&
			s.includes(".chatBrutIn.test") &&
			s.includes(".chatBrutWord.test")
		) {
			cachedProfanityFilter = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedShotFeedback: MovementFunction | undefined;

/** First-person shot feedback: view punch, muzzle flash, smoke, casing, sound. */
export function findLocalShotFeedbackFunction(): MovementFunction | undefined {
	if (cachedShotFeedback) return cachedShotFeedback;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".vpP+=") &&
			s.includes(".vrollP+=") &&
			s.includes("uniforms.uFlash.value") &&
			s.includes(".smoke.spawn") &&
			s.includes(".shots++")
		) {
			cachedShotFeedback = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedSatelliteActivate: MovementFunction | undefined;

/** Activates the satellite killstreak for an entity/team. */
export function findSatelliteActivateFunction(): MovementFunction | undefined {
	if (cachedSatelliteActivate) return cachedSatelliteActivate;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".satOwner=") &&
			s.includes(".sat[t.team]=") &&
			s.includes('"sat_on"') &&
			s.includes('"sat_enemy"')
		) {
			cachedSatelliteActivate = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedEmpActivate: MovementFunction | undefined;

/** Activates the EMP killstreak (jams the enemy team's minimap/devices). */
export function findEmpActivateFunction(): MovementFunction | undefined {
	if (cachedEmpActivate) return cachedEmpActivate;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".iem[0]=") &&
			s.includes(".iem[1]=") &&
			s.includes(".iemOwner=") &&
			s.includes('"iem_on"') &&
			s.includes('"iem_enemy"')
		) {
			cachedEmpActivate = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedDamage: MovementFunction | undefined;

/** Applies damage/kill events to an entity (the game's shared hurt function). */
export function findDamageFunction(): MovementFunction | undefined {
	if (cachedDamage) return cachedDamage;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".health-=") &&
			s.includes(".dmgBy.set(") &&
			s.includes(".finalPending") &&
			s.includes(".hitLog")
		) {
			cachedDamage = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedMeleeSwing: MovementFunction | undefined;

/** Starts a first-person melee swing (knife/bat/axe/sword animation + audio). */
export function findPlayerMeleeSwingFunction(): MovementFunction | undefined {
	if (cachedMeleeSwing) return cachedMeleeSwing;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".knifeTarget=") &&
			s.includes(".knifeHit=false") &&
			s.includes(".knifeNew=") &&
			s.includes(".knifeKick=false") &&
			s.includes(".swings++")
		) {
			cachedMeleeSwing = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedKnifeDraw: MovementFunction | undefined;

/** Draws the melee weapon (sets the local knife-out state). */
export function findKnifeDrawFunction(): MovementFunction | undefined {
	if (cachedKnifeDraw) return cachedKnifeDraw;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".knifeOut=true") &&
			s.includes(".knifeHold=") &&
			s.includes(".reload=null") &&
			s.includes(".boltT=0") &&
			s.includes('"draw"')
		) {
			cachedKnifeDraw = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedKnifeHolster: MovementFunction | undefined;

/** Holsters the melee weapon back to the selected gun. */
export function findKnifeHolsterFunction(): MovementFunction | undefined {
	if (cachedKnifeHolster) return cachedKnifeHolster;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".knifeOut=false") &&
			s.includes(".busy=false") &&
			!s.includes(".knifeHold=") &&
			!s.includes(".readyAt") &&
			!s.includes('"pickup"')
		) {
			cachedKnifeHolster = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedCtfState: MovementFunction | undefined;

/** Returns the current CTF flag state/score snapshot (`{ f, s, ... }`). */
export function findCtfStateFunction(): MovementFunction | undefined {
	if (cachedCtfState) return cachedCtfState;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.match(/at===1\?\w+\(/) &&
			s.includes("score.slice()") &&
			s.includes("Math.ceil(") &&
			!s.includes("function Yse")
		) {
			cachedCtfState = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedNetId: MovementFunction | undefined;

/** Resolves an entity to its network peer id (`Y8`). */
export function findNetIdFunction(): MovementFunction | undefined {
	if (cachedNetId) return cachedNetId;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".me") &&
			s.includes(".isRemote") &&
			s.includes(".netBot") &&
			s.includes(".netId")
		) {
			cachedNetId = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedAreaPointRender: MovementFunction | undefined;

/** Per-frame color lookup for domination/hardpoint area points (`Fae`). */
export function findAreaPointRenderFunction(): MovementFunction | undefined {
	if (cachedAreaPointRender) return cachedAreaPointRender;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".contest)return") &&
			s.includes(".owner===-1)return") &&
			s.includes(".hot") &&
			s.includes(".ally")
		) {
			cachedAreaPointRender = fn;
			return fn;
		}
	}
	return undefined;
}

const runtimeAreaPoints = new Map<any, number>();
const RUNTIME_AREA_POINT_TTL = 500;

/** Remember a live domination/hardpoint point seen during its render pass. */
export function captureRuntimeAreaPoint(point: any): void {
	try {
		if (
			point === null ||
			typeof point !== "object" ||
			typeof point.x !== "number" ||
			typeof point.y !== "number" ||
			typeof point.z !== "number" ||
			typeof point.owner !== "number" ||
			typeof point.v !== "number"
		) {
			return;
		}
		runtimeAreaPoints.set(point, performance.now());
	} catch {}
}

/** Area points (domination A/B/C or the hardpoint) seen in the last frame. */
export function getRuntimeAreaPoints(): any[] {
	const now = performance.now();
	for (const [point, seenAt] of runtimeAreaPoints) {
		if (now - seenAt > RUNTIME_AREA_POINT_TTL) runtimeAreaPoints.delete(point);
	}
	return [...runtimeAreaPoints.keys()];
}

let cachedUavDeploy: MovementFunction | undefined;

/** Uses the player's ready UAV (`BY`). */
export function findUavDeployFunction(): MovementFunction | undefined {
	if (cachedUavDeploy) return cachedUavDeploy;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".ks.uav") &&
			s.includes('("uav")') &&
			s.includes(".ks.uav=false")
		) {
			cachedUavDeploy = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedHeliDeploy: MovementFunction | undefined;

/** Uses the player's ready helicopter (`iJ`). */
export function findHeliDeployFunction(): MovementFunction | undefined {
	if (cachedHeliDeploy) return cachedHeliDeploy;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".ks.heli") &&
			s.match(/\w+\(\w+\.ent\)/) &&
			s.includes('("heli")') &&
			s.includes(".ks.heli=false")
		) {
			cachedHeliDeploy = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedHeliActive: MovementFunction | undefined;

/** Whether the player's team already has an airborne helicopter (`SK`). */
export function findHeliActiveFunction(): MovementFunction | undefined {
	if (cachedHeliActive) return cachedHeliActive;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".helis.some") &&
			s.includes('state!=="crash"') &&
			s.includes("owner===") &&
			!s.includes(".inMecha")
		) {
			cachedHeliActive = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedFpvUse: MovementFunction | undefined;

/** Uses the player's ready kamikaze drone (`mY("fpv")`). */
export function findFpvUseFunction(): MovementFunction | undefined {
	if (cachedFpvUse) return cachedFpvUse;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.match(/\.ks\[\w+\]&&\w+\(\w+\)/) &&
			s.match(/\.ks\[\w+\]=false/)
		) {
			cachedFpvUse = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedDroneUpdate: MovementFunction | undefined;

/** Per-frame update of an active kamikaze drone (`HJ`). */
export function findDroneUpdateFunction(): MovementFunction | undefined {
	if (cachedDroneUpdate) return cachedDroneUpdate;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.match(/\w+\.t\+=\w+;if\(\w+\.ai\)/) &&
			s.includes(".accel") &&
			s.match(/\w+\.boom||\w+\.t>=\w+.life/)
		) {
			cachedDroneUpdate = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedDroneDeploy: MovementFunction | undefined;

/** Creates a kamikaze drone for a player (`bJ`). */
export function findDroneDeployFunction(): MovementFunction | undefined {
	if (cachedDroneDeploy) return cachedDroneDeploy;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('"fpv_on"') &&
			s.includes('"fpv_enemy"') &&
			s.includes('("Drone in flight")') &&
			s.includes(".mesh.visible=false") &&
			s.includes(".vel.set(")
		) {
			cachedDroneDeploy = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedDroneExplosion: MovementFunction | undefined;

/** Local kamikaze drone explosion/damage routine (`nN`). */
export function findDroneExplosionFunction(): MovementFunction | undefined {
	if (cachedDroneExplosion) return cachedDroneExplosion;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('("boom"') &&
			s.includes(".y<p+.3") &&
			s.includes("1-d/i") &&
			s.includes("lastForce") &&
			s.includes("radial:true")
		) {
			cachedDroneExplosion = fn;
			return fn;
		}
	}
	return undefined;
}

const runtimeDrones = new Map<any, number>();
const RUNTIME_DRONE_TTL = 500;

/** Remember a live kamikaze drone object seen during its update. */
export function captureRuntimeDrone(drone: any): void {
	try {
		if (
			drone === null ||
			typeof drone !== "object" ||
			!drone.owner ||
			!drone.pos ||
			typeof drone.pos.x !== "number"
		) {
			return;
		}
		runtimeDrones.set(drone, performance.now());
	} catch {}
}

/** Kamikaze drones seen updated in the last 500 ms. */
export function getRuntimeDrones(): any[] {
	const now = performance.now();
	for (const [drone, seenAt] of runtimeDrones) {
		if (now - seenAt > RUNTIME_DRONE_TTL || drone.dead) {
			runtimeDrones.delete(drone);
		}
	}
	return [...runtimeDrones.keys()];
}


let cachedGrenadeSpawn: MovementFunction | undefined;

/** Spawns a thrown frag/flash/smoke grenade (`Eq`). */
export function findGrenadeSpawnFunction(): MovementFunction | undefined {
	if (cachedGrenadeSpawn) return cachedGrenadeSpawn;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("asleep:false") &&
			s.includes("spinW:") &&
			s.includes("axis:") &&
			s.includes(".normalize()") &&
			s.includes(".clone()")
		) {
			cachedGrenadeSpawn = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedNetEvent: MovementFunction | undefined;

/** Queues an outbound network event for an entity (`R7`). */
export function findNetEventFunction(): MovementFunction | undefined {
	if (cachedNetEvent) return cachedNetEvent;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".netQ") &&
			s.includes(".list.push") &&
			s.includes(".snapshot=null") &&
			s.includes('"hit"') &&
			s.includes('"kill"')
		) {
			cachedNetEvent = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedControllerState: any;
let controllerSearchDone = false;

/**
 * The local controller state object (ammo/nade inventory, selected grenade).
 * Discovered by shape through lexical globals; undefined when page evaluation
 * is blocked or the object cannot be resolved.
 */
export function findLocalControllerState(): any | undefined {
	if (cachedControllerState) return cachedControllerState;
	if (controllerSearchDone) return undefined;
	controllerSearchDone = true;

	const names = new Set<string>();
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (!s.includes(".nadeType") || !s.includes(".nades") || !s.includes(".nadeState")) {
			continue;
		}
		for (const id of identifiersIn(s)) {
			if (id.length <= 6) names.add(id);
		}
	}
	if (names.size === 0) return undefined;
	for (const value of resolveLexicalGlobals([...names]).values()) {
		if (
			value !== null &&
			typeof value === "object" &&
			typeof value.nades === "number" &&
			typeof value.nadeType === "string" &&
			"nadeState" in value &&
			value.ent &&
			typeof value.ent.pos?.x === "number"
		) {
			cachedControllerState = value;
			return value;
		}
	}
	return undefined;
}

let cachedSaveSnapshot: MovementFunction | undefined;

/** Builds the serialized arsenal save object (progress, cfg, custom loadouts). */
export function findSaveSnapshotFunction(): MovementFunction | undefined {
	if (cachedSaveSnapshot) return cachedSaveSnapshot;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("catalog:1") &&
			s.includes(".wxp") &&
			s.includes(".chMaps") &&
			s.includes(".dailyPaid") &&
			s.includes("JSON.stringify(")
		) {
			cachedSaveSnapshot = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedLoadProgress: MovementFunction | undefined;

/** Applies/migrates a serialized arsenal save object into the live progress state. */
export function findLoadProgressFunction(): MovementFunction | undefined {
	if (cachedLoadProgress) return cachedLoadProgress;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("1e8") &&
			s.includes("1e7") &&
			s.includes(".dailyPaid") &&
			s.includes(".chMaps") &&
			s.includes(".wxp") &&
			s.includes(".custom")
		) {
			cachedLoadProgress = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedHorizontalCollision: MovementFunction | undefined;

/** Resolves horizontal (X/Z) map collisions for an entity position (`fl`). */
export function findHorizontalCollisionFunction(): MovementFunction | undefined {
	if (cachedHorizontalCollision) return cachedHorizontalCollision;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("for(let it=0;it<3;it++)") &&
			s.includes(".y1<=i+rl") &&
			s.includes(".hard") &&
			s.includes("xi.x0")
		) {
			cachedHorizontalCollision = fn;
			return fn;
		}
	}
	return undefined;
}

/** Resolves vertical ceiling collisions for an entity (`ul`). */
export function findCeilingCollisionFunction(): MovementFunction | undefined {
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes(".pos.y=Math.max(") &&
			s.includes("-r-1e-6") &&
			s.includes(".vy=0") &&
			s.includes("dl(")
		) {
			return fn;
		}
	}
	return undefined;
}

/** Leaves/ends the current match and returns to the menu (`n2`). */
export function findLeaveMatchFunction(): MovementFunction | undefined {
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('.state="menu"') &&
			s.includes("dee.edit=false") &&
			s.includes("dee.lobbyBack") &&
			s.includes("document.pointerLockElement")
		) {
			return fn;
		}
	}
	return undefined;
}

/** Leaves the current lobby/room and resets the network state (`h6`). */
export function findLeaveLobbyFunction(): MovementFunction | undefined {
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('role:"off"') &&
			s.includes(".players.clear()") &&
			s.includes(".banned.clear()") &&
			s.includes(".quickJoin") &&
			s.includes(".hostConn=null")
		) {
			return fn;
		}
	}
	return undefined;
}

/** Starts public matchmaking / requeue (`dhe`). */
export function findQuickMatchFunction(): MovementFunction | undefined {
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("Looking for a public match...") &&
			s.includes('"matchload"') &&
			s.includes('"mlWait"') &&
			s.includes('"mlBack"')
		) {
			return fn;
		}
	}
	return undefined;
}

let cachedNetworkState: any;
let cachedNetworkMissAt = 0;

function isNetworkState(value: any): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		value.players instanceof Map &&
		value.remotes instanceof Map &&
		typeof value.role === "string" &&
		typeof value.phase === "string" &&
		"joined" in value
	);
}

/**
 * The live online/room state object (players Map, remotes Map, room code,
 * roles). It is a lexical global, so resolve its identifier via page
 * functions that touch both `.players` and `.remotes`.
 */
export function findNetworkState(): any {
	if (isNetworkState(cachedNetworkState)) return cachedNetworkState;
	const now = performance.now();
	if (now - cachedNetworkMissAt < 2000) return undefined;

	const ids = new Set<string>();
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (!s.includes(".players") || !s.includes(".remotes")) continue;
		for (const m of s.matchAll(/[A-Za-z_$][\w$]*/g)) {
			const id = m[0];
			if (id.length <= 12) ids.add(id);
		}
	}
	if (ids.size === 0) {
		cachedNetworkMissAt = now;
		return undefined;
	}
	const names = [...ids];
	const globals = resolvePageGlobals(names);
	for (const value of globals.values()) {
		if (isNetworkState(value)) {
			cachedNetworkState = value;
			return value;
		}
	}
	const lexical = resolveLexicalGlobals(names);
	for (const value of lexical.values()) {
		if (isNetworkState(value)) {
			cachedNetworkState = value;
			return value;
		}
	}
	cachedNetworkMissAt = now;
	return undefined;
}


let cachedAccountApply: MovementFunction | undefined;

/** Applies account/level data from the auth response to the client state (`zre`). */
export function findAccountApplyFunction(): MovementFunction | undefined {
	if (cachedAccountApply) return cachedAccountApply;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			/\.user=\w+\.user\|\|null/.test(s) &&
			/\.level=\w+\.level\|\|null/.test(s) &&
			s.includes(".carryCap=") &&
			s.includes(".recent=") &&
			s.includes(".stats=")
		) {
			cachedAccountApply = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedAccountRefresh: MovementFunction | undefined;

/** Re-fetches the current account and applies it (`Rre`). */
export function findAccountRefreshFunction(): MovementFunction | undefined {
	if (cachedAccountRefresh) return cachedAccountRefresh;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("1200,3500") &&
			s.includes('"me"') &&
			s.includes('.state="ready"') &&
			s.includes('.state="off"')
		) {
			cachedAccountRefresh = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedArsenalRefresh: MovementFunction | undefined;

/** Refreshes the visible arsenal/loadout editor screens (`K$`). */
export function findArsenalRefreshFunction(): MovementFunction | undefined {
	if (cachedArsenalRefresh) return cachedArsenalRefresh;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('.screen==="arsenal"') &&
			s.includes('.screen==="loadouts"') &&
			s.includes(".forEach(")
		) {
			cachedArsenalRefresh = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedArsenalTouch: MovementFunction | undefined;

/** Marks the save dirty and schedules writing it (`Q$`). */
export function findArsenalTouchFunction(): MovementFunction | undefined {
	if (cachedArsenalTouch) return cachedArsenalTouch;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (s.includes(".lt=Math.max(Date.now(),") && s.includes(".lt+1")) {
			cachedArsenalTouch = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedCollisionBoxQuery: MovementFunction | undefined;

/** Spatial collision-box query over a world rectangle (`sl`). */
export function findCollisionBoxQueryFunction(): MovementFunction | undefined {
	if (cachedCollisionBoxQuery) return cachedCollisionBoxQuery;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes("*1e3+") &&
			s.includes(".get(") &&
			s.includes("Math.floor(") &&
			s.includes(")}return ")
		) {
			cachedCollisionBoxQuery = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedNickCommit: MovementFunction | undefined;

/** Commits the player's nickname from the account/input into network state (`Q3`). */
export function findNickCommitFunction(): MovementFunction | undefined {
	if (cachedNickCommit) return cachedNickCommit;
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			s.includes('"cod_nick"') &&
			s.includes('"netName"') &&
			s.includes(".displayName") &&
			s.includes(".trim()") &&
			s.includes("setItem(")
		) {
			cachedNickCommit = fn;
			return fn;
		}
	}
	return undefined;
}

let cachedAccountState: any;

function isAccountState(value: any): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		"user" in value &&
		"level" in value &&
		"stats" in value &&
		"carryCap" in value &&
		"claimKey" in value &&
		typeof value.state === "string"
	);
}

/** Resolves the account state singleton (`xre`) with `user`, `level`, `seq`, etc. */
export function findAccountState(): any {
	if (isAccountState(cachedAccountState)) return cachedAccountState;
	const ids = new Set<string>();
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			(s.includes(".carryCap=") && s.includes(".recent=") && s.includes(".stats=")) ||
			(s.includes("1200,3500") && s.includes('"me"') && s.includes('.state="ready"'))
		) {
			for (const m of s.matchAll(/[A-Za-z_$][\w$]*/g)) {
				if (m[0].length <= 12) ids.add(m[0]);
			}
		}
	}
	if (ids.size > 0) {
		const names = [...ids];
		for (const value of resolvePageGlobals(names).values()) {
			if (isAccountState(value)) {
				cachedAccountState = value;
				return value;
			}
		}
		for (const value of resolveLexicalGlobals(names).values()) {
			if (isAccountState(value)) {
				cachedAccountState = value;
				return value;
			}
		}
	}
	return undefined;
}

let cachedPlatformState: any;

function isPlatformState(value: any): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		"user" in value &&
		"sdk" in value &&
		"userReady" in value &&
		"adBusy" in value &&
		"noChat" in value
	);
}

/** Resolves the portal/platform state singleton (`ke`) with `user`, `sdk`, etc. */
export function findPlatformState(): any {
	if (isPlatformState(cachedPlatformState)) return cachedPlatformState;
	const ids = new Set<string>();
	for (const fn of findPageFunctions()) {
		const s = fn.source;
		if (
			(s.includes(".adBusy") && s.includes(".adOn")) ||
			(s.includes(".userReady") && s.includes(".sdk"))
		) {
			for (const m of s.matchAll(/[A-Za-z_$][\w$]*/g)) {
				if (m[0].length <= 12) ids.add(m[0]);
			}
		}
	}
	if (ids.size > 0) {
		const names = [...ids];
		for (const value of resolvePageGlobals(names).values()) {
			if (isPlatformState(value)) {
				cachedPlatformState = value;
				return value;
			}
		}
		for (const value of resolveLexicalGlobals(names).values()) {
			if (isPlatformState(value)) {
				cachedPlatformState = value;
				return value;
			}
		}
	}
	return undefined;
}
