import { createModManager as create } from "@vape-rewrite/core";

import Fly from "./features/modules/impl/blatant/fly/Fly";
import Speed from "./features/modules/impl/blatant/Speed";
import SafeWalk from "./features/modules/impl/utility/SafeWalk";
import Sprint from "./features/modules/impl/utility/Sprint";
import Velocity from "./features/modules/impl/combat/Velocity";
import KillAura from "./features/modules/impl/blatant/KillAura";
import AntiVoid from "./features/modules/impl/blatant/AntiVoid";
import Scaffold from "./features/modules/impl/blatant/Scaffold";
import AdBypass from "./features/modules/impl/utility/AdBypass";
import AutoQuest from "./features/modules/impl/utility/AutoQuest";
import AutoStars from "./features/modules/impl/utility/AutoStars";
import Blink from "./features/modules/impl/utility/Blink";
import FakeLag from "./features/modules/impl/utility/FakeLag";
import Breaker from "./features/modules/impl/minigames/Breaker";
import Chams from "./features/modules/impl/render/Chams";
import HighJump from "./features/modules/impl/blatant/HighJump";
import NewAccount from "./features/modules/impl/utility/NewAccount";

create(
	new Velocity,
	new KillAura,
	new Speed,
	new Fly,
	new Scaffold,
	new AntiVoid,
	new SafeWalk,
	new Sprint,
	new AdBypass,
	new AutoQuest,
	new AutoStars,
	new Blink,
	new FakeLag,
	new Breaker,
	new Chams,
	HighJump,
	new NewAccount
);
