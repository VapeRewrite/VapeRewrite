/**
 * Standalone tool to download all of meeland's source into a directory.
 * Brave is gay and requires a flag for `showDirectoryPicker` to be registered:
 * https://github.com/brave/brave-browser/issues/29411
 * Any chromium-based browser other than Brave (for the reason mentioned above) should work.
 * @module
 */
{
	/**
	 * @param {FileSystemDirectoryHandle} root
	 * @param {string} url
	 */
	async function processURL(root, url) {
		const response = await fetch(url);
		if (!response.ok) {
			console.warn(`Failed: ${url} (${response.status})`);
			return;
		}
		const u = new URL(url, location.href);

		const match = u.pathname.match(/\/assets\/(.+)$/);
		if (!match) return;

		const relativePath = match[1];
		const parts = relativePath.split("/");

		let dir = root;

		for (const part of parts.slice(0, -1)) {
			dir = await dir.getDirectoryHandle(part, { create: true });
		}

		const filename = parts.at(-1);
		const file = await dir.getFileHandle(filename, { create: true });

		const writable = await file.createWritable();
		await writable.write(await response.blob());
		await writable.close();

		console.log(`Downloaded ${relativePath}`);
	}
    /**
     * delay in ms before showing the directory picker,
     * since if you're in devtools / not focused on the game,
     * it immediately rejects the promise with "user aborted the operation"
     */
    const PICK_FOLDER_DELAY = 0.5e3;
	async function main() {
		const urls = [...new Set(
			performance.getEntriesByType("resource")
				.map(e => e.name)
				.filter(u =>
					/\/assets\/.*\.js(?:[?#]|$)/.test(u)
				)
		)];

		await new Promise((res) => setTimeout(res, PICK_FOLDER_DELAY));
		/** @type {FileSystemDirectoryHandle} */
		const root = await showDirectoryPicker({ mode: "readwrite", startIn: "documents" });

        /** @type {Promise<void>[]} */
		const promises = [];
		/** @type {string[]} */
		const chunks = Object.values(window.MeelandBoot.chunks);
		const all = new Set([...urls.map(x => `${x}.map`), ...chunks.map(x => `${x}.map`)]);
		for (const url of all) {
			promises.push(processURL(root, url));
		}

		await Promise.all(promises);

		console.log(`Downloaded all ${urls.length} modules.`);
	}
	main();
}
