import type { BaseHudElement } from "@vape-rewrite/core";

import { render } from "@solidjs/web";
import { getName, type ModeLike } from "@vape-rewrite/core";
import { HudManager } from "@vape-rewrite/core";
import { JSXHudElement } from "@vape-rewrite/core";
import { dragHandleAttrName } from "@vape-rewrite/core";
import { shadowWrapper } from "@vape-rewrite/core";
import { createSignal, For, Show } from "solid-js";

import {
	ColorSliderComponent,
	DropdownComponent,
	SliderComponent,
	ToggleComponent,
} from "./components";

// HUD Manager Panel (horizontal bar at bottom)
function HudManagerPanel() {
	const [position, setPosition] = createSignal({
		x: window.innerWidth / 2 - 150,
		y: window.innerHeight - 100,
	});
	const [dragging, setDragging] = createSignal(false);
	const [dragOffset, setDragOffset] = createSignal({ x: 0, y: 0 });
	const [showAddMenu, setShowAddMenu] = createSignal(false);
	const [showSettings, setShowSettings] = createSignal(false);

	// oxlint-disable-next-line no-unassigned-vars
	let panelRef: HTMLDivElement | undefined;

	const handlePointerDown = (e: PointerEvent) => {
		const target = e.target as HTMLElement;
		if (!target.closest(`[${dragHandleAttrName}]`)) return;

		const rect = panelRef?.getBoundingClientRect();
		if (rect) {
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

	const selectedHud = HudManager.selectedHudAccessor;

	const handleAddHud = (hudClass: new () => BaseHudElement) => {
		const hud = new hudClass();
		HudManager.addHudElement(hud);
		setShowAddMenu(false);
	};

	const handleDeleteHud = () => {
		const hud = selectedHud();
		if (hud) {
			HudManager.removeHudElement(hud);
		}
	};
	const handleClose = () => {
		setShowSettings(false);
		setShowAddMenu(false);
	};
	// TODO: fix overlay system (you can't move, pin, or configure elements)
	return (
		<Show when={false}>
			{/* Background blur overlay */}
			<div class="vape-overlay-bg" style={{ "z-index": "9998" }} />

			<div
				ref={panelRef}
				class="vape-panel vape-hud-bar"
				style={{
					position: "fixed",
					left: `${position().x}px`,
					top: `${position().y}px`,
					"background-color": "var(--vape-main)",
					"border-radius": "8px",
					"z-index": "10002",
				}}
				onPointerDown={handlePointerDown}
				onPointerUp={handlePointerUp}
				onPointerMove={handlePointerMove}
			>
				{/* Drag handle */}
				<div
					{...{ [dragHandleAttrName]: "" }}
					style={{
						width: "20px",
						height: "32px",
						display: "flex",
						"align-items": "center",
						"justify-content": "center",
						cursor: dragging() ? "grabbing" : "grab",
						opacity: "0.5",
					}}
				>
					<div
						style={{
							width: "3px",
							height: "16px",
							"background-color": "var(--vape-text-dark)",
							"border-radius": "2px",
						}}
					/>
				</div>

				{/* Add button */}
				<button
					style={{
						width: "32px",
						height: "32px",
						"background-color": "var(--vape-accent)",
						border: "none",
						"border-radius": "6px",
						cursor: "pointer",
						display: "flex",
						"align-items": "center",
						"justify-content": "center",
						color: "white",
						"font-size": "20px",
						"font-weight": "bold",
						transition: "opacity 0.16s linear",
					}}
					type="button"
					onClick={() => setShowAddMenu(!showAddMenu())}
					onPointerEnter={(e) => {
						e.currentTarget.style.opacity = "0.8";
					}}
					onPointerLeave={(e) => {
						e.currentTarget.style.opacity = "1";
					}}
				>
					+
				</button>

				{/* Settings button (only when HUD selected) */}
				<button
					style={{
						width: "32px",
						height: "32px",
						"background-color": "var(--vape-main-light)",
						border: "none",
						"border-radius": "6px",
						cursor: selectedHud() ? "pointer" : "not-allowed",
						display: "flex",
						"align-items": "center",
						"justify-content": "center",
						transition: "background-color 0.16s linear",
						opacity: selectedHud() ? "1" : "0.3",
					}}
					type="button"
					disabled={!selectedHud()}
					onClick={() => selectedHud() && setShowSettings(!showSettings())}
					onPointerEnter={(e) => {
						if (selectedHud()) {
							e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
						}
					}}
					onPointerLeave={(e) => {
						if (selectedHud()) {
							e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
						}
					}}
				>
					<span
						style={{
							color: "var(--vape-text)",
							"font-size": "16px",
						}}
					>
						⚙
					</span>
				</button>

				{/* Delete button (only when HUD selected) */}
				<button
					style={{
						width: "32px",
						height: "32px",
						"background-color": "rgb(180, 50, 50)",
						border: "none",
						"border-radius": "6px",
						cursor: selectedHud() ? "pointer" : "not-allowed",
						display: "flex",
						"align-items": "center",
						"justify-content": "center",
						color: "white",
						"font-size": "18px",
						transition: "opacity 0.16s linear",
						opacity: selectedHud() ? "1" : "0.3",
					}}
					type="button"
					disabled={!selectedHud()}
					onClick={() => selectedHud() && handleDeleteHud()}
					onPointerEnter={(e) => {
						if (selectedHud()) {
							e.currentTarget.style.opacity = "0.8";
						}
					}}
					onPointerLeave={(e) => {
						if (selectedHud()) {
							e.currentTarget.style.opacity = "1";
						}
					}}
				>
					×
				</button>

				{/* Close button */}
				<button
					class="vape-close-btn"
					style={{
						width: "32px",
						height: "32px",
						"background-color": "var(--vape-main-light)",
						"border-radius": "6px",
						transition: "background-color 0.16s linear",
						"margin-left": "8px",
					}}
					type="button"
					onClick={handleClose}
					onPointerEnter={(e) => {
						e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
					}}
					onPointerLeave={(e) => {
						e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
					}}
				>
					<span
						style={{
							color: "var(--vape-text)",
							"font-size": "18px",
							"font-weight": "bold",
						}}
					>
						×
					</span>
				</button>

				{/* Add menu popup */}
				<Show when={showAddMenu()}>
					<div
						style={{
							position: "absolute",
							bottom: "48px",
							left: "40px",
							"background-color": "var(--vape-main-dark)",
							"border-radius": "6px",
							"box-shadow": "0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)",
							padding: "4px",
							"min-width": "150px",
						}}
					>
						<For each={HudManager.getHudTypes()}>
							{(hudClass) => {
								const instance = new hudClass();
								return (
									<button
										style={{
											width: "100%",
											height: "32px",
											"background-color": "transparent",
											border: "none",
											cursor: "pointer",
											display: "flex",
											"align-items": "center",
											padding: "0 12px",
											color: "var(--vape-text)",
											"font-size": "13px",
											"font-family": "Arial, sans-serif",
											"border-radius": "4px",
											transition: "background-color 0.16s linear",
										}}
										type="button"
										onClick={() => handleAddHud(hudClass)}
										onPointerEnter={(e) => {
											e.currentTarget.style.backgroundColor = "var(--vape-main-light)";
										}}
										onPointerLeave={(e) => {
											e.currentTarget.style.backgroundColor = "transparent";
										}}
									>
										{instance.name}
									</button>
								);
							}}
						</For>
					</div>
				</Show>

				{/* Settings popup */}
				<Show when={showSettings() && selectedHud()}>
					<div
						style={{
							position: "absolute",
							bottom: "48px",
							left: "80px",
							"background-color": "var(--vape-main-dark)",
							"border-radius": "6px",
							"box-shadow": "0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)",
							padding: "8px 0",
							"min-width": "220px",
						}}
					>
						<div
							style={{
								padding: "0 12px 8px 12px",
								"border-bottom": "1px solid var(--vape-divider)",
								"margin-bottom": "4px",
							}}
						>
							<span
								style={{
									color: "var(--vape-text)",
									"font-size": "13px",
									"font-family": "Arial, sans-serif",
									"font-weight": "600",
								}}
							>
								{selectedHud()?.name} Settings
							</span>
						</div>
						{/** biome-ignore lint/style/noNonNullAssertion: selectedHud is confirmed to not be null in this `<Show>` condition */}
						<HudSettings hud={selectedHud()!} />
					</div>
				</Show>
			</div>
		</Show>
	);
}

function HudSettings(props: { hud: BaseHudElement }) {
	return (
		<div>
			<Show
				when={props.hud.settings.length > 0}
				fallback={
					<div style={{ padding: "12px", "text-align": "center" }}>
						<span
							style={{
								color: "var(--vape-text-darker)",
								"font-size": "11px",
								"font-family": "Arial, sans-serif",
							}}
						>
							No settings available
						</span>
					</div>
				}
			>
				<For each={props.hud.settings}>
					{(setting) => {
						const isVisible = () => {
							if (setting.visible) {
								return setting.visible();
							}
							return true;
						};

						return (
							<Show when={isVisible()}>
								{(() => {
									switch (setting.type) {
										case "toggle":
											return (
												<ToggleComponent
													name={setting.name}
													enabled={setting.value()}
													onChange={setting.setValue}
												/>
											);
										case "slider":
											return (
												<SliderComponent
													name={setting.name}
													value={setting.value()}
													min={setting.min}
													max={setting.max}
													onChange={setting.setValue}
												/>
											);
										case "dropdown":
											return (
												<DropdownComponent
													name={setting.name}
													value={getName(setting.value())}
													options={setting.options.map(getName)}
													onChange={(val) => {
														const option = setting.options.find(
															(o: ModeLike) => getName(o) === val,
														);
														if (option) setting.setValue(option);
													}}
													onExpandChange={() => {}}
												/>
											);
										case "colorslider":
											return (
												<ColorSliderComponent
													name={setting.name}
													hue={setting.hue()}
													sat={setting.sat()}
													value={setting.value().v}
													opacity={setting.opacity()}
													onChange={setting.setColor}
												/>
											);
										default:
											return null;
									}
								})()}
							</Show>
						);
					}}
				</For>
			</Show>
		</div>
	);
}

// HUD Element Renderer
function HudElementRenderer(props: { hud: JSXHudElement }) {
	const [dragging, setDragging] = createSignal(false);
	const [dragOffset, setDragOffset] = createSignal({ x: 0, y: 0 });

	// oxlint-disable-next-line no-unassigned-vars
	let elementRef: HTMLDivElement | undefined;

	const handlePointerDown = (e: PointerEvent) => {
		const rect = elementRef?.getBoundingClientRect();
		if (rect) {
			setDragOffset({
				x: e.clientX - rect.left,
				y: e.clientY - rect.top,
			});
			setDragging(true);
			HudManager.selectedHud = props.hud;
			e.preventDefault();
			e.stopPropagation();
		}
	};

	const handlePointerMove = (e: PointerEvent) => {
		if (dragging()) {
			props.hud.position = {
				x: e.clientX - dragOffset().x,
				y: e.clientY - dragOffset().y,
			};
		}
	};

	const handlePointerUp = () => {
		setDragging(false);
	};

	const _isSelected = () => HudManager.selectedHud === props.hud;
	return (
		<Show when={props.hud.visibleAccessor()}>
			<div
				ref={elementRef}
				style={{
					position: "fixed",
					left: `${props.hud.positionAccessor().x}px`,
					top: `${props.hud.positionAccessor().y}px`,
					"z-index": "9999",
					"user-select": "none",
					cursor: /*hudManagerActive() ? (dragging() ? "grabbing" : "grab") : */ "default",
					outline:
						/*isSelected() && hudManagerActive() ? "2px solid var(--vape-accent)" : */ "none",
					"outline-offset": "2px",
				}}
				onPointerDown={handlePointerDown}
				onPointerUp={handlePointerUp}
				onPointerMove={handlePointerMove}
			>
				{props.hud.render()}
			</div>
		</Show>
	);
}

// Main HUD container
function HudContainer() {
	const hudElements = HudManager.hudElementsAccessor;

	return (
		<>
			<For each={hudElements().filter((x) => x instanceof JSXHudElement)}>
				{(hud) => <HudElementRenderer hud={hud} />}
			</For>
			<HudManagerPanel />
		</>
	);
}

export function initHudGUI() {
	const container = document.createElement("div");
	container.id = "hud-gui-container";
	shadowWrapper.wrapper.appendChild(container);

	render(() => <HudContainer />, container);
}
