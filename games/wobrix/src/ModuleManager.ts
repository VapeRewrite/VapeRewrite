import { createModManager as create } from "@vape-rewrite/core";
import Aimbot from "./features/modules/impl/combat/Aimbot";
import GunModifier from "./features/modules/impl/combat/GunModifier";
import KillAura from "./features/modules/impl/combat/KillAura";
import MagicBullet from "./features/modules/impl/combat/MagicBullet";
import AutoCTF from "./features/modules/impl/blatant/AutoCTF";
import Fly from "./features/modules/impl/blatant/Fly";
import NoClip from "./features/modules/impl/blatant/NoClip";
import Phase from "./features/modules/impl/blatant/Phase";
import Speed from "./features/modules/impl/blatant/Speed";
import TPAura from "./features/modules/impl/blatant/TPAura";
import Spammer from "./features/modules/impl/utility/Spammer";
import AutoStreaks from "./features/modules/impl/utility/AutoStreaks";
import AntiStaff from "./features/modules/impl/utility/AntiStaff";
import NameSpoofer from "./features/modules/impl/utility/NameSpoofer";
import UnlockAll from "./features/modules/impl/utility/UnlockAll";
import StatSpoofer from "./features/modules/impl/utility/StatSpoofer";
import FilterBypass from "./features/modules/impl/utility/FilterBypass";
import Radar from "./features/modules/impl/render/Radar";
import AntiJam from "./features/modules/impl/render/AntiJam";

create(
	new Aimbot(),
	new AutoCTF(),
	new GunModifier(),
	new KillAura(),
	new MagicBullet(),
	new Fly(),
	new NoClip(),
	new Phase(),
	new Speed(),
	new TPAura(),
	new Spammer(), new AutoStreaks(), new AntiStaff(), new NameSpoofer(), new UnlockAll(), new StatSpoofer(), new FilterBypass(), new Radar(), new AntiJam());
