import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { QuestProgress } from "ws-packets/src/objects/Quest";
import { i18n } from "@/src/translations/i18n";
import { Quests } from "@/src/components/Quests";

jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr", t: (key: string, options?: Record<string, unknown>): string => key === "app:profile.formats.progress" ? `${options?.value}/${options?.max}` : key
} }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (path: string): string => `icon:${path}`, getIconOrNull: (path: string): string => `icon:${path}`
} }));

const LIST = "commands:missions.quests.list";
const SEEDS: QuestProgress = {
	kind: "steps",
	questId: "seeds",
	steps: [
		"commonHerb",
		"goldenClover",
		"lunarMoss"
	],
	stepsDone: 1,
	hintValues: { level: 20 }
};
const RECIPES: QuestProgress = {
	kind: "collection",
	questId: "cookingRecipes",
	found: 2,
	total: 5,
	categories: [
		{
			categoryId: "witch", found: 2, total: 2
		},
		{
			categoryId: "cookingLevel", found: 0, total: 3, nextRequirement: 4
		}
	]
};

describe("quests", () => {
	it("says so when no quest is under way", async () => {
		await render(<Quests quests={[]} />);
		expect(screen.getByText("commands:missions.quests.noOngoingQuest")).toBeTruthy();
	});

	it("shows the step to do now and its hint, without spoiling the ones after", async () => {
		await render(<Quests quests={[SEEDS]} />);
		expect(screen.getByText(`${LIST}.seeds.steps.goldenClover.label`)).toBeTruthy();
		expect(screen.getByText("1/3")).toBeTruthy();
		await fireEvent.press(screen.getByText(`${LIST}.seeds.name`));
		expect(screen.getByText(`${LIST}.seeds.steps.goldenClover.hint`)).toBeTruthy();
		expect(screen.getByText(`${LIST}.seeds.steps.commonHerb.label`)).toBeTruthy();
		expect(screen.queryByText(`${LIST}.seeds.steps.lunarMoss.label`)).toBeNull();
	});

	it("only tells how to go on for the categories still to complete", async () => {
		await render(<Quests quests={[RECIPES]} />);
		await fireEvent.press(screen.getByText(`${LIST}.cookingRecipes.name`));
		expect(screen.getByText(new RegExp(`${LIST}.cookingRecipes.categories.cookingLevel.hint`, "u"))).toBeTruthy();
		expect(screen.queryByText(new RegExp(`${LIST}.cookingRecipes.categories.witch.hint`, "u"))).toBeNull();
	});

	it("draws the emphasis of a hint instead of showing its markers", async () => {
		jest.spyOn(i18n, "t").mockImplementation(key => String(key).endsWith(".next") ? "Au **niveau 4**" : String(key));
		await render(<Quests quests={[RECIPES]} />);
		await fireEvent.press(screen.getByText(`${LIST}.cookingRecipes.name`));
		expect(screen.getByText("niveau 4")).toBeTruthy();
		expect(screen.queryByText(/\*\*/u)).toBeNull();
		jest.restoreAllMocks();
	});

	it("keeps the quests already told under their own heading", async () => {
		await render(<Quests quests={[
			{
				...SEEDS, stepsDone: 3
			}
		]} />);
		expect(screen.getByText("app:quests.done")).toBeTruthy();
		expect(screen.getByText("app:quests.completed")).toBeTruthy();
	});
});
