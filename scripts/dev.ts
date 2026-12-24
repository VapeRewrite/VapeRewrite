import { spawn, spawnSync, type ChildProcess } from "node:child_process";

const children = new Set<ChildProcess>();
let shuttingDown = false;

function killTree(child: ChildProcess) {
	if (!child.pid) return;

	if (process.platform === "win32") {
		spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
			stdio: "ignore",
			windowsHide: true,
		});
	} else {
		try {
			process.kill(-child.pid, "SIGTERM");
		} catch {
			child.kill("SIGTERM");
		}
	}
}

function shutdown(code = 0): never {
	if (shuttingDown) process.exit(code);
	shuttingDown = true;

	for (const child of children) killTree(child);
	process.exit(code);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
	process.on(signal, () => shutdown(130));
}
if (process.platform === "win32") {
	process.on("SIGBREAK", () => shutdown(130));
}

function spawnChild(args: string[], keep = true) {
	const child = spawn(process.execPath, args, {
		stdio: "inherit",
		detached: process.platform !== "win32",
	});

	if (keep) {
		children.add(child);
		child.on("exit", () => children.delete(child));
	}

	return child;
}

function waitForExit(child: ChildProcess) {
	return new Promise<number>((resolve) => {
		child.on("exit", (code, signal) =>
			resolve(code ?? (signal ? 1 : 0)),
		);
	});
}

async function main() {
	const build = spawnChild(["run", "build:packages"], false);
	const buildCode = await waitForExit(build);
	if (shuttingDown) return;
	if (buildCode !== 0) process.exit(buildCode);

	spawnChild([
		"run",
		"--parallel",
		"--no-orphans",
		"dev:packages",
		"dev:games",
	]);
}

void main();
