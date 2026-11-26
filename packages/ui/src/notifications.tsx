import { render } from "@solidjs/web";
import { getResourceURL } from "@vape-rewrite/core";
import { notificationsEnabled } from "@vape-rewrite/core";
import { shadowWrapper } from "@vape-rewrite/core";
import { createSignal, For, onSettled } from "solid-js";

type NotificationType = "info" | "warning" | "alert";

const PROGRESS_COLORS: Record<NotificationType, string> = {
	alert: "rgb(250, 50, 56)",
	warning: "rgb(236, 129, 43)",
	info: "rgb(220, 220, 220)",
};

interface Notification {
	id: number;
	title: string;
	message: string;
	type: NotificationType;
	duration: number;
}

const [notifications, setNotifications] = createSignal<Notification[]>([]);
let notificationId = 0;

export function showNotification(
	title: string,
	message: string,
	type: NotificationType = "info",
	duration: number = 3000,
) {
	if (!notificationsEnabled()) return;
	const id = notificationId++;
	const notification: Notification = { id, title, message, type, duration };

	setNotifications((prev) => [...prev, notification]);

	setTimeout(() => {
		setNotifications((prev) => prev.filter((n) => n.id !== id));
	}, duration + 400);
}

function NotificationContainer() {
	return (
		<div
			style={{
				position: "fixed",
				inset: "0",
				"z-index": "10002",
				"pointer-events": "none",
			}}
		>
			<For each={notifications()}>
				{(notification, index) => (
					<NotificationItem notification={notification} offset={29 + 78 * (index() + 1)} />
				)}
			</For>
		</div>
	);
}

function NotificationItem(props: { notification: Notification; offset: number }) {
	const [exiting, setExiting] = createSignal(false);
	const [mounted, setMounted] = createSignal(false);

	onSettled(() => {
		requestAnimationFrame(() => {
			setMounted(true);
		});
		return () => clearTimeout(timer);
	});

	const timer = setTimeout(() => {
		setExiting(true);
	}, props.notification.duration);

	return (
		<div
			style={{
				position: "absolute",
				right: "0",
				top: `calc(100% - ${props.offset}px)`,
				width: "266px",
				height: "75px",
				"background-color": "rgba(26, 25, 26, 0.5)",
				"border-radius": "5px",
				"box-shadow": "0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)",
				overflow: "hidden",
				"pointer-events": "auto",
				animation: exiting()
					? "ntSlideOut 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards"
					: "ntSlideIn 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards",
			}}
		>
			<img
				src={getResourceURL(props.notification.type)}
				alt=""
				style={{
					position: "absolute",
					left: "-1px",
					top: "-1px",
					width: "60px",
					height: "60px",
				}}
			/>

			<div
				style={{
					position: "absolute",
					left: "46px",
					top: "16px",
					right: "10px",
					color: "var(--vape-text)",
					"font-size": "14px",
					"font-weight": "600",
					"font-family": "Arial, sans-serif",
					"text-align": "left",
					"white-space": "nowrap",
					overflow: "hidden",
					"text-overflow": "ellipsis",
				}}
			>
				{props.notification.title}
			</div>

			<div
				style={{
					position: "absolute",
					left: "47px",
					top: "44px",
					color: "rgb(0, 0, 0)",
					"font-size": "14px",
					"font-family": "Arial, sans-serif",
					opacity: "0.5",
					"text-align": "left",
					"white-space": "nowrap",
					overflow: "hidden",
					"text-overflow": "ellipsis",
				}}
			>
				{props.notification.message}
			</div>

			<div
				style={{
					position: "absolute",
					left: "46px",
					top: "43px",
					right: "10px",
					color: "var(--vape-text-dark)",
					"font-size": "14px",
					"font-family": "Arial, sans-serif",
					"text-align": "left",
					"white-space": "nowrap",
					overflow: "hidden",
					"text-overflow": "ellipsis",
				}}
			>
				{props.notification.message}
			</div>

			<div
				style={{
					position: "absolute",
					bottom: "3px",
					left: "3px",
					right: "10px",
					height: "3px",
					"background-color": PROGRESS_COLORS[props.notification.type],
					"border-radius": "1px",
					"transform-origin": "left center",
					animation: mounted()
						? `ntProgress ${props.notification.duration}ms linear forwards`
						: "none",
				}}
			/>
		</div>
	);
}

export function initNotifications() {
	const container = document.createElement("div");
	container.id = "notifications-container";
	shadowWrapper.wrapper.appendChild(container);

	render(() => <NotificationContainer />, container);
}
