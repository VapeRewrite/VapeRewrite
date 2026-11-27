import { createModManager as create } from "@vape-rewrite/core";

import Fly from "./features/modules/impl/blatant/fly/Fly";
import Speed from "./features/modules/impl/blatant/Speed";
import SafeWalk from "./features/modules/impl/utility/SafeWalk";
import Sprint from "./features/modules/impl/utility/Sprint";
import Velocity from "./features/modules/impl/combat/Velocity";

create(
	new Velocity,
	new Speed,
	new Fly,
	new SafeWalk,
	new Sprint
);
