import { readFileSync } from "fs";
import { join } from "path";
import i18next from "i18next";
import { StepQuestProgress } from "ws-packets/src/objects/Quest";
import { questStepLabel } from "@/src/display/Quests";
import "@/src/translations/i18n";

const LANGUAGES = [
	"fr",
	"en",
	"de",
	"es",
	"it",
	"pt",
	"id"
];

function texts(language: string, file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/${file}.json`), "utf8"));
}

describe("the steps of a quest", () => {
	afterAll(async () => {
		await i18next.changeLanguage("fr");
	});

	it.each(LANGUAGES)("are named without the marks of Discord in %s, even when they name something bold", async language => {
		for (const file of ["commands", "models"]) {
			i18next.addResourceBundle(language, file, texts(language, file), true, true);
		}
		await i18next.changeLanguage(language);
		const list = (texts(language, "commands") as { missions: { quests: { list: Record<string, { steps?: object }> } } }).missions.quests.list;
		const quests = Object.entries(list).filter(([, quest]) => quest.steps);
		expect(quests.length).toBeGreaterThan(0);
		for (const [questId, quest] of quests) {
			const steps = Object.keys(quest.steps ?? {});
			const progress = {
				kind: "steps", questId, steps, stepsDone: 0, hintValues: {}
			} as StepQuestProgress;
			for (const stepIndex of steps.keys()) {
				expect(questStepLabel(progress, stepIndex)).toMatch(/^[^*]+$/u);
			}
		}
	});
});
