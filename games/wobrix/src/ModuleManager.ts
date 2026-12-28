import { createModManager as create } from "@vape-rewrite/core";
import Aimbot from "./features/modules/impl/combat/Aimbot";
import GunModifier from "./features/modules/impl/combat/GunModifier";
import KillAura from "./features/modules/impl/combat/KillAura";
import Fly from "./features/modules/impl/blatant/Fly";
import Speed from "./features/modules/impl/blatant/Speed";
import TPAura from "./features/modules/impl/blatant/TPAura";
import Spammer from "./features/modules/impl/utility/Spammer";
import FilterBypass from "./features/modules/impl/utility/FilterBypass";
import Radar from "./features/modules/impl/render/Radar";
import AntiJam from "./features/modules/impl/render/AntiJam";

create(
	new Aimbot(),
	new GunModifier(),
	new KillAura(),
	new Fly(),
	new Speed(),
	new TPAura(),
	new Spammer(), new FilterBypass(), new Radar(), new AntiJam());
