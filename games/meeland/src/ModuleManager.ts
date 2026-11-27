import { createModManager as create } from "@vape-rewrite/core";

import Fly from "./features/modules/impl/blatant/fly/Fly";
import Speed from "./features/modules/impl/blatant/Speed";
import SafeWalk from "./features/modules/impl/utility/SafeWalk";
import Sprint from "./features/modules/impl/utility/Sprint";
import Velocity from "./features/modules/impl/combat/Velocity";
import KillAura from "./features/modules/impl/blatant/KillAura";
import AntiVoid from "./features/modules/impl/blatant/AntiVoid";

create(
	new Velocity,
	new KillAura,
	new Speed,
	new Fly,
	new AntiVoid,
	new SafeWalk,
	new Sprint
);
