import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import {
	SmallEventChoiceResult, SmallEventChoiceResultRes
} from "ws-packets/src/fromServer/smallEvents/SmallEventChoiceResultRes";
import { SmallEventChoiceOutcome } from "@/src/collectors/SmallEventChoiceOutcome";

jest.mock("@/src/translations/i18n", () => ({
	i18n: {
		t: (key: string): string => key, tArray: (): string[] => []
	}
}));

jest.mock("@/src/store/usePlayerProfile", () => ({
	usePlayerProfile: (): object => ({
		status: "ready", data: { pseudo: "Drapht" }
	})
}));

/** Every result, with the Discord translation its story must be told with. */
const RESULTS: [SmallEventChoiceResult, string][] = [
	[
		{
			event: "altar", outcome: "notContributed", amount: 100, current: 20, threshold: 500, canAfford: false
		}, "smallEvents:altar.notEnoughMoney"
	],
	[
		{
			event: "altar", outcome: "contributed", amount: 100, current: 120, threshold: 500, blessingTriggered: false, blessingType: 0, bonusGems: 0, bonusItemGiven: false, badgeAwarded: false
		}, "smallEvents:altar.contributed"
	],
	[
		{
			event: "badPet", outcome: "resolved", loveLost: 2, actionId: "flee", petId: 4, sex: "m"
		}, "smallEvents:badPet.outcomes.flee.fail"
	],
	[
		{
			event: "cart", outcome: "resolved", accepted: true, canAfford: true, isScam: false, isDisplayed: false, pointsWon: 20
		}, "smallEvents:cart.unknownDestinationTravelDone"
	],
	[
		{
			event: "fightPet", outcome: "success", actionId: "attack", isFemale: false
		}, "smallEvents:fightPet.fightPetActions.attack.success"
	],
	[
		{
			event: "gardener", outcome: "resolved", interactionName: "seed", conditionKey: "paidAccepted", plantId: 1, materialId: 0, cost: 10
		}, "smallEvents:gardener.rewards.seed.paidAccepted"
	],
	[
		{
			event: "pveIsland", outcome: "accepted", alone: true, pointsWon: 30
		}, "smallEvents:goToPVEIsland.endStoryAccept"
	],
	[
		{
			event: "pveIsland", outcome: "notEnoughGems"
		}, "smallEvents:goToPVEIsland.notEnoughGems"
	],
	[
		{
			event: "goblets", outcome: "resolved", malus: "time", goblet: "metal", value: 15
		}, "smallEvents:gobletsGame.results.time"
	],
	[
		{
			event: "interactPoor", outcome: "donated"
		}, "smallEvents:interactOtherPlayers.poor_give_money"
	],
	[
		{
			event: "limoges",
			outcome: "success",
			shouldHaveAccepted: true,
			reward: {
				experience: 10, score: 20
			}
		}, "smallEvents:limoges.recap.success.accept"
	],
	[
		{
			event: "petFood", outcome: "found_by_pet", foodType: "soup", petSex: "f", loveChange: 4
		}, "smallEvents:petFood.outcomes.found_by_pet_soup"
	],
	[
		{
			event: "recipeShop",
			outcome: "accepted",
			source: "farmer",
			recipe: {
				recipeId: "healthPotion", level: 2, recipeType: "POTION_HEALTH"
			},
			recipeCost: 300
		}, "commands:report.city.homes.cooking.recipeDiscovered"
	],
	[
		{
			event: "shop", outcome: "purchased"
		}, "smallEvents:shop.purchased"
	],
	[
		{
			event: "epicShop", outcome: "cannotBuy"
		}, "smallEvents:epicItemShop.notEnoughMoney"
	]
];

describe("SmallEventChoiceOutcome", () => {
	it.each(RESULTS)("result %# is told with the Discord text", async (result, storyKey) => {
		const onContinue = jest.fn();
		await render(<SmallEventChoiceOutcome outcome={{ result } as SmallEventChoiceResultRes} onContinue={onContinue} />);

		expect(screen.getByText(new RegExp(storyKey.replace(/\./g, "\\.")))).toBeTruthy();
		expect(screen.getByText("app:adventure.ownJournal")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.smallEvent.continue"));
		expect(onContinue).toHaveBeenCalledTimes(1);
	});

	it.each(RESULTS.filter(([result]) => result.event === "badPet" || result.event === "petFood"))(
		"does not show a numeric affection change for result %#",
		async result => {
			await render(<SmallEventChoiceOutcome outcome={{ result } as SmallEventChoiceResultRes} onContinue={jest.fn()} />);

			expect(screen.queryByText("app:adventure.choiceResults.fields.affection")).toBeNull();
		}
	);

	it.each([true, false])("tells whether the gardener's plant went straight to the home chest (%s)", async sentToHomeStorage => {
		await render(<SmallEventChoiceOutcome outcome={{ result: {
			event: "gardener",
			outcome: "resolved",
			interactionName: "plant",
			conditionKey: "none",
			plantId: 3,
			materialId: 0,
			cost: 0,
			...sentToHomeStorage ? { sentToHomeStorage } : {}
		} } as SmallEventChoiceResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText(/smallEvents:gardener\.rewards\.plant$/u)).toBeTruthy();
		expect(screen.queryByText(/plantSentToHomeStorage/u) !== null).toBe(sentToHomeStorage);
	});

	it.each([
		["seed", "app:inventory.seed"],
		["plant", "app:adventure.choiceResults.fields.plant"]
	])("tells a seed from the plant it will become (%s)", async (interactionName, kind) => {
		await render(<SmallEventChoiceOutcome outcome={{ result: {
			event: "gardener", outcome: "resolved", interactionName, conditionKey: "free", plantId: 2, materialId: 0, cost: 0
		} } as SmallEventChoiceResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText(kind)).toBeTruthy();
	});

	it("tells the score of the cart once, under its story", async () => {
		await render(<SmallEventChoiceOutcome outcome={{ result: {
			event: "cart", outcome: "resolved", accepted: true, canAfford: true, isScam: false, isDisplayed: true, pointsWon: 20, price: 250, arrivalMapId: 4
		} } as SmallEventChoiceResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText("smallEvents:cart.normalTravelDone")).toBeTruthy();
		expect(screen.getByText("−250")).toBeTruthy();
		expect(screen.getByText("models:map_locations.4.name")).toBeTruthy();
		expect(screen.getByText("+20")).toBeTruthy();
	});

	it("shows every reward granted when an altar blessing is triggered", async () => {
		await render(<SmallEventChoiceOutcome outcome={{ result: {
			event: "altar",
			outcome: "contributed",
			amount: 100,
			current: 500,
			threshold: 500,
			blessingTriggered: true,
			blessingType: 4,
			bonusGems: 2,
			bonusItemGiven: true,
			badgeAwarded: true
		} } as SmallEventChoiceResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText("app:adventure.choiceResults.fields.blessing")).toBeTruthy();
		expect(screen.getByText("app:adventure.choiceResults.fields.bonusItem")).toBeTruthy();
		expect(screen.getByText("app:adventure.choiceResults.fields.badge")).toBeTruthy();
	});
});
