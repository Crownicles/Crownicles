import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

// Stryker copies Lib into a sandbox below the project, but Lang stays at the repository root.
function findLangDirectory(): string {
	let directory = import.meta.dirname;
	while (directory !== dirname(directory)) {
		const lang = join(directory, "Lang");
		if (existsSync(join(lang, "fr"))) {
			return lang;
		}
		directory = dirname(directory);
	}
	throw new Error("Missing Crownicles translation directory (Lang)");
}

export const LANG_DIR = findLangDirectory();
