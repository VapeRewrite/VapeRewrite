import type Mod from "../../../modules/api/Module";

import {
	ArgumentType,
	type CommandContext,
	CommandErrorType,
	type StringReader,
	type Suggestions,
	type SuggestionsBuilder,
} from "@wq2/brigadier-ts";

import ModuleManager, { P } from "../../../modules/api/ModuleManager";

export const MODULE_NOT_FOUND = new CommandErrorType((found) => `Module "${found}" not found`);

export default class ModuleArgumentType extends ArgumentType<Mod> {
	listSuggestions(
		_context: CommandContext<unknown>,
		builder: SuggestionsBuilder,
	): Promise<Suggestions> {
		const suggestions = ModuleManager.instance.moduleNames.filter((m) =>
			m.toLowerCase().startsWith(builder.getRemaining().toLowerCase()),
		);
		let b = builder;
		for (const suggestion of suggestions) {
			b = b.suggest(suggestion);
		}
		return b.buildPromise();
	}

	parse(reader: StringReader): Mod {
		const start = reader.getCursor();
		const name = reader.readString();
		const mod = ModuleManager.instance.findModule(P.byName(name));
		if (mod === undefined) {
			reader.setCursor(start);
			throw MODULE_NOT_FOUND.createWithContext(reader, name);
		}
		return mod;
	}
}
