import { render } from "@solidjs/web";
import { listConfigs, loadConfig, loadedConfig, saveConfig } from "@vape-rewrite/core";
import { getResourceURL } from "@vape-rewrite/core";
import { dragHandleAttrName } from "@vape-rewrite/core";
import { shadowWrapper } from "@vape-rewrite/core";
import { createEffect, createSignal, For, Show } from "solid-js";

import { guiVisible } from "./guiState";

export const [profilesPanelVisible, setProfilesPanelVisible] = createSignal(false);

interface Profile {
	name: string;
	active: boolean;
}

function ProfilesPanel() {
	const [position, setPosition] = createSignal({ x: 240, y: 120 });
	const [dragging, setDragging] = createSignal(false);
	const [dragOffset, setDragOffset] = createSignal({ x: 0, y: 0 });
	const [profiles, setProfiles] = createSignal<Profile[]>([]);

	const [configName, setConfigName] = createSignal("");

	function refreshProfiles() {
		setProfiles(listConfigs().map((n) => ({ name: n, active: n === loadedConfig.name })));
	}

	// oxlint-disable-next-line no-unassigned-vars
	let windowRef: HTMLDivElement | undefined;

	const handlePointerDown = (e: PointerEvent) => {
		const target = e.target as HTMLElement;
		if (!target.closest(`[${dragHandleAttrName}]`)) return;

		const rect = windowRef?.getBoundingClientRect();
		if (rect && e.clientY - rect.top < 40) {
			setDragOffset({
				x: e.clientX - rect.left,
				y: e.clientY - rect.top,
			});
			setDragging(true);
			e.preventDefault();
		}
	};

	const handlePointerMove = (e: PointerEvent) => {
		if (dragging()) {
			setPosition({
				x: e.clientX - dragOffset().x,
				y: e.clientY - dragOffset().y,
			});
		}
	};

	const handlePointerUp = () => {
		setDragging(false);
	};

	shadowWrapper.root.addEventListener("pointermove", handlePointerMove);
	shadowWrapper.root.addEventListener("pointerup", handlePointerUp);

	const isVisible = () => guiVisible() && profilesPanelVisible();

	// Refresh the profile list whenever the panel becomes visible so newly
	// created profiles and the active one stay in sync.
	createEffect(isVisible, (visible) => {
		if (visible) refreshProfiles();
	});

	const selectProfile = (profileName: string) => {
		saveConfig(loadedConfig.name);
		loadConfig(profileName);
		refreshProfiles();
	};

	const createProfile = () => {
		const name = configName().trim();
		if (!name) return;
		saveConfig(name);
		loadConfig(name);
		setConfigName("");
		refreshProfiles();
	};

	return (
		<Show when={isVisible()}>
			<div
				ref={windowRef}
				class="vape-panel"
				style={{
					position: "fixed",
					left: `${position().x}px`,
					top: `${position().y}px`,
					width: "220px",
					"background-color": "var(--vape-main)",
					"z-index": "10001",
				}}
				onPointerDown={handlePointerDown}
			>
				{/* Header */}
				<div
					{...{ [dragHandleAttrName]: "" }}
					class="vape-header"
					style={{
						cursor: dragging() ? "grabbing" : "grab",
						"border-bottom": `1px solid var(--vape-divider)`,
					}}
				>
					<img
						src={getResourceURL("profiles")}
						alt=""
						style={{
							width: "16px",
							height: "16px",
							filter: "brightness(0) invert(0.8)",
						}}
					/>
					<span
						style={{
							"margin-left": "8px",
							color: "var(--vape-text)",
							"font-size": "13px",
							flex: "1",
							"font-family": "Arial, sans-serif",
						}}
					>
						Profiles
					</span>
					<button
						class="vape-close-btn"
						type="button"
						onClick={() => setProfilesPanelVisible(false)}
						onPointerenter={(e) => {
							e.currentTarget.style.opacity = "1";
						}}
						onPointerleave={(e) => {
							e.currentTarget.style.opacity = "0.7";
						}}
					>
						<img
							src={getResourceURL("close")}
							alt="Close"
							style={{
								width: "10px",
								height: "10px",
							}}
						/>
					</button>
				</div>

				{/* Profiles list */}
				<div
					style={{
						"max-height": "400px",
						"overflow-y": "auto",
					}}
					class="clickgui-scrollbar"
				>
					<For each={profiles()}>
						{(profile) => (
							<div
								class="vape-btn-row"
								style={{
									padding: "0 12px",
									"background-color": profile.active ? "var(--vape-accent)" : "var(--vape-main)",
								}}
								onClick={() => selectProfile(profile.name)}
								onPointerEnter={(e) => {
									if (!profile.active) {
										e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
									}
								}}
								onPointerLeave={(e) => {
									if (!profile.active) {
										e.currentTarget.style.backgroundColor = "var(--vape-main)";
									}
								}}
							>
								<span
									style={{
										color: profile.active ? "rgb(255, 255, 255)" : "var(--vape-text)",
										"font-size": "14px",
										flex: "1",
										"font-family": "Arial, sans-serif",
										"font-weight": profile.active ? "700" : "normal",
									}}
								>
									{profile.name}
								</span>
							</div>
						)}
					</For>
				</div>

				{/* Add profile button */}

				<input type="text" value={configName()} onChange={(e) => setConfigName(e.target.value)} />

				<button
					class="vape-btn-row"
					style={{
						padding: "0 12px",
						"background-color": "var(--vape-main)",
					}}
					type="submit"
					onClick={createProfile}
					onPointerEnter={(e) => {
						e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
					}}
					onPointerLeave={(e) => {
						e.currentTarget.style.backgroundColor = "var(--vape-main)";
					}}
				>
					<span
						style={{
							color: "var(--vape-text)",
							"font-size": "14px",
							flex: "1",
							"font-family": "Arial, sans-serif",
							"font-weight": "normal",
						}}
					>
						Create
					</span>
				</button>
			</div>
		</Show>
	);
}

export function initProfilesPanel() {
	const container = document.createElement("div");
	container.id = "profiles-panel-container";
	shadowWrapper.wrapper.appendChild(container);

	render(() => <ProfilesPanel />, container);
}
