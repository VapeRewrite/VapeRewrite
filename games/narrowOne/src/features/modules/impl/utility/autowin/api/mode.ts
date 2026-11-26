import Bus from "@/Bus";

export abstract class GameMode {
	readonly name: string;

	enable() {
		Bus.registerSubscriber(this);
		this.onEnable();
	}

	disable() {
		Bus.unregisterSubscriber(this);
		this.onDisable();
	}

	protected onEnable(): void {}
	protected onDisable(): void {}
	abstract tick(): void;
}
