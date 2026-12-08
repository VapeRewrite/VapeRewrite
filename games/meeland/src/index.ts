import "@vape-rewrite/core/meta.js?userscript-metadata";
import "@vape-rewrite/core/types/vm.d.ts";
import "./meta.js?userscript-metadata";
import "./ModuleManager";
import "./Bus";
import "@vape-rewrite/core";
import "./hooks/init";
import "./utils/refs/playcanvas";
import "./utils/refs/three";
import "./utils/network/packetQueueManager";
import { initApp } from "@vape-rewrite/ui";

import { initHudSystem } from "@/features/hud";
import { showNotification } from "@vape-rewrite/ui-api";
initApp();
initHudSystem();
showNotification("Notice", "This only supports BedWars", "warning", 2e3);
