import { addBind } from "@vape-rewrite/core";
import { toggleGUI } from "@vape-rewrite/core";
import { logger } from "@vape-rewrite/core";
import { siteKey } from "@vape-rewrite/core";
import { createEffect, createSignal } from "solid-js";

export { guiVisible, setGuiVisible } from "@vape-rewrite/core";

function readStoredJSON<T>(key: string, fallback: T): T {
	try {
		const raw = GM_getValue<string>(key, "");
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}

// Category window visibility states - all hidden by default
const initialCategories: Record<string, boolean> = {
	combat: false,
	blatant: false,
	utility: false,
	world: false,
	render: false,
	inventory: false,
	minigames: false,
};

export const [categoryWindows, setCategoryWindows] = createSignal<Record<string, boolean>>({
	...initialCategories,
	...readStoredJSON<Partial<Record<string, boolean>>>(siteKey("vapeGuiCategoryWindows"), {}),
} as Record<string, boolean>);

// Toggle category window
export function toggleCategoryWindow(category: string) {
	setCategoryWindows((prev) => ({
		...prev,
		[category]: !prev[category],
	}));
}

// Check if category window is visible
export function isCategoryWindowVisible(category: string): boolean {
	return categoryWindows()[category] || false;
}

// Per-category expanded state (right-click or header click to expand)
export const [categoryExpanded, setCategoryExpanded] = createSignal<Record<string, boolean>>(
	readStoredJSON<Record<string, boolean>>(siteKey("vapeGuiCategoryExpanded"), {}),
);

export function toggleCategoryExpanded(category: string) {
	setCategoryExpanded((prev) => ({
		...prev,
		[category]: !prev[category],
	}));
}

// Category window positions - cascading offsets so they don't overlap
const initialPositions: Record<string, { x: number; y: number }> = {
	combat: { x: 240, y: 46 },
	blatant: { x: 260, y: 76 },
	render: { x: 280, y: 106 },
	utility: { x: 300, y: 136 },
	world: { x: 320, y: 166 },
	inventory: { x: 340, y: 196 },
	minigames: { x: 360, y: 226 },
};

export const [categoryWindowPositions, setCategoryWindowPositions] = createSignal<
	Record<string, { x: number; y: number }>
>({
	...initialPositions,
	...readStoredJSON<Partial<Record<string, { x: number; y: number }>>>(
		siteKey("vapeGuiCategoryPositions"),
		{},
	),
} as Record<string, { x: number; y: number }>);

export function setCategoryWindowPosition(category: string, x: number, y: number) {
	setCategoryWindowPositions((prev) => ({
		...prev,
		[category]: { x, y },
	}));
}

export const [legitWindowVisible, setLegitWindowVisible] = createSignal(
	readStoredJSON<boolean>(siteKey("vapeGuiLegitWindowVisible"), false),
);
export const [legitWindowPosition, setLegitWindowPosition] = createSignal(
	readStoredJSON<{ x: number; y: number }>(siteKey("vapeGuiLegitWindowPosition"), {
		x: 300,
		y: 100,
	}),
);
export function toggleLegitWindow() {
	setLegitWindowVisible((v) => !v);
}

export const [friendsPanelVisible, setFriendsPanelVisible] = createSignal(
	readStoredJSON<boolean>(siteKey("vapeGuiFriendsPanelVisible"), false),
);
export const [targetsPanelVisible, setTargetsPanelVisible] = createSignal(
	readStoredJSON<boolean>(siteKey("vapeGuiTargetsPanelVisible"), false),
);
export const [friendsPanelPosition, setFriendsPanelPosition] = createSignal(
	readStoredJSON<{ x: number; y: number }>(siteKey("vapeGuiFriendsPanelPosition"), {
		x: 240,
		y: 46,
	}),
);
export const [targetsPanelPosition, setTargetsPanelPosition] = createSignal(
	readStoredJSON<{ x: number; y: number }>(siteKey("vapeGuiTargetsPanelPosition"), {
		x: 260,
		y: 60,
	}),
);

function persist(key: string, get: () => unknown) {
	return createEffect(
		() => JSON.stringify(get()),
		(data) => GM_setValue(siteKey(key), data),
	);
}

// Persist ClickGUI state so it survives page reloads.
persist("vapeGuiCategoryWindows", categoryWindows);
persist("vapeGuiCategoryPositions", categoryWindowPositions);
persist("vapeGuiCategoryExpanded", categoryExpanded);
persist("vapeGuiLegitWindowVisible", legitWindowVisible);
persist("vapeGuiLegitWindowPosition", legitWindowPosition);
persist("vapeGuiFriendsPanelVisible", friendsPanelVisible);
persist("vapeGuiTargetsPanelVisible", targetsPanelVisible);
persist("vapeGuiFriendsPanelPosition", friendsPanelPosition);
persist("vapeGuiTargetsPanelPosition", targetsPanelPosition);

try {
	// Also register RightShift as alternative
	addBind("ShiftRight", "gui-toggle-shift", (e) => {
		e.preventDefault();
		e.stopPropagation();
		toggleGUI();
	});
} catch (error) {
	logger.error("Failed to register GUI keybinds:", error);
}

// export const [scriptsList, setScriptsList] = createSignal<string[]>([]);
// export const [scriptsEnabled, setScriptsEnabled] = createSignal<string[]>([]);
// export const [scriptsData, setScriptsData] = createSignal<Record<string, string>>({});
// export const [scriptsPanelVisible, setScriptsPanelVisible] = createSignal(false);
// export const [scriptsPanelPosition, setScriptsPanelPosition] = createSignal<Position>({ x: 0, y: 0 });
