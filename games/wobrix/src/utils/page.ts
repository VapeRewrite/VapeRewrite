/**
 * The Wobrix boot bundle is a classic (non-module) script, so its top-level
 * `const`/`let` bindings live in the page's global lexical scope rather than
 * on `window`. Function declarations (like the movement step) still show up as
 * window properties, but objects they reference have to be resolved through
 * page evaluation when the page allows it.
 */
const w = (unsafeWindow ?? window) as any;

let pageEvalDisabled = false;

/** Evaluate an expression in the page's global scope, if its CSP permits it. */
function evaluateInPage(expression: string): any {
	if (pageEvalDisabled) return undefined;
	try {
		const PageFunction = w.Function;
		if (typeof PageFunction === "function") {
			return PageFunction(`return (${expression})`)();
		}
	} catch {}
	try {
		if (typeof w.eval === "function") return w.eval(expression);
	} catch {}
	// Both constructors failed (usually a strict CSP without 'unsafe-eval').
	// Don't keep retrying and spamming the console on every scan.
	pageEvalDisabled = true;
	return undefined;
}

/** Evaluate an identifier only if it is a safe JS identifier. */
export function pageGlobalByName<T = any>(name: string): T | undefined {
	if (!/^[A-Za-z_$][\w$]*$/.test(name)) return undefined;
	if (Object.prototype.hasOwnProperty.call(w, name)) {
		try {
			const direct = w[name];
			if (direct !== undefined) return direct as T;
		} catch {}
	}
	// Lexical global (const/let) — only reachable through page evaluation.
	return evaluateInPage(
		`typeof ${name} !== "undefined" ? ${name} : undefined`,
	) as T | undefined;
}

/**
 * Resolve a batch of identifiers to their page values. Window properties are
 * read directly (works under any CSP); lexical globals are resolved in one
 * page evaluation so failure is cheap and doesn't repeat per name.
 */
export function resolvePageGlobals(names: string[]): Map<string, any> {
	const out = new Map<string, any>();
	const needEval: string[] = [];

	for (const name of names) {
		if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
		let direct: any;
		try {
			direct = w[name];
		} catch {
			continue;
		}
		if (direct !== undefined && direct !== null) out.set(name, direct);
		else needEval.push(name);
	}

	if (needEval.length === 0 || pageEvalDisabled) return out;

	const checks = needEval
		.map(
			(name) =>
				`try { if (typeof ${name} !== "undefined") r[${JSON.stringify(name)}] = ${name}; } catch {}`,
		)
		.join("\n");
	const result = evaluateInPage(`(() => { const r = {}; ${checks} return r; })()`);
	if (result && typeof result === "object") {
		for (const [name, value] of Object.entries(result)) {
			if (value !== undefined && value !== null) out.set(name, value);
		}
	}
	return out;
}

/**
 * Resolve identifiers in the page's global lexical scope, ignoring shadowing
 * window properties. Useful when a global `window.T0` function hides a
 * top-level `const T0` binding from direct property access.
 */
export function resolveLexicalGlobals(names: string[]): Map<string, any> {
	const out = new Map<string, any>();
	const safe = names.filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
	if (safe.length === 0 || pageEvalDisabled) return out;
	const checks = safe
		.map(
			(name) =>
				`try { if (typeof ${name} !== "undefined") r[${JSON.stringify(name)}] = ${name}; } catch {}`,
		)
		.join("\n");
	const result = evaluateInPage(`(() => { const r = {}; ${checks} return r; })()`);
	if (result && typeof result === "object") {
		for (const [name, value] of Object.entries(result)) {
			if (value !== undefined && value !== null) out.set(name, value);
		}
	}
	return out;
}

export function pageFunctionSource(fn: Function): string {
	try {
		return Function.prototype.toString.call(fn);
	} catch {
		return "";
	}
}

export interface PageFunction {
	name: string;
	fn: Function;
	source: string;
}

/** All global function declarations currently attached to the page window. */
export function findPageFunctions(): PageFunction[] {
	const out: PageFunction[] = [];
	let names: string[];
	try {
		names = Object.getOwnPropertyNames(w);
	} catch {
		return out;
	}
	for (const name of names) {
		let value: unknown;
		try {
			value = w[name];
		} catch {
			continue;
		}
		if (typeof value !== "function") continue;
		const source = pageFunctionSource(value);
		// Skip native/built-in functions and userscript-manager wrappers.
		if (!source || source.includes("[native code]")) continue;
		if (source.length < 40) continue;
		out.push({ name, fn: value as Function, source });
	}
	return out;
}
