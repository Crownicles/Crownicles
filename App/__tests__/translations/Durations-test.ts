import { readFileSync } from "fs";
import { join } from "path";

const LANGUAGES = [
	"fr",
	"en",
	"de",
	"es",
	"it",
	"pt",
	"id"
];

describe("durations", () => {
	it.each(LANGUAGES)("never end with a full stop in %s: a sentence that ends with one would end twice", language => {
		const { adventure } = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/app.json`), "utf-8")) as {
			adventure: { duration: Record<string, string> };
		};
		expect(Object.values(adventure.duration).filter(duration => duration.endsWith("."))).toEqual([]);
	});
});
