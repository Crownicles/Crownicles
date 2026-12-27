import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import { SmallEventResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { AutomaticSmallEventOutcome } from "@/src/collectors/AutomaticSmallEventOutcome";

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

describe("AutomaticSmallEventOutcome", () => {
	it.each([
		[
			{
				eventName: "SmallEventWinHealthPacket", data: { amount: 12 }
			},
			"smallEvents:introsmallEvents:winHealth.stories",
			"app:adventure.event.fields.health"
		],
		[
			{
				eventName: "SmallEventAdvanceTimePacket", data: { amount: 15 }
			},
			"smallEvents:introsmallEvents:advanceTime.stories",
			"app:adventure.automaticResults.fields.timeGained"
		],
		[
			{
				eventName: "SmallEventBigBadPacket",
				data: {
					kind: "LIFE_LOSS", lifeLost: 5, moneyLost: 0, receivedStory: "x"
				}
			},
			"smallEvents:introsmallEvents:bigBad.lifeLoss",
			"app:adventure.event.fields.health"
		],
		[
			{
				eventName: "SmallEventClassPacket",
				data: {
					classKind: "basic", interactionName: "winMoney", amount: 96
				}
			},
			"smallEvents:introsmallEvents:class.basic.winMoney",
			"app:adventure.event.fields.money"
		],
		[
			{
				eventName: "SmallEventPetPacket",
				data: {
					interactionName: "loseTime", amount: 10, petTypeId: 1, petSex: "m"
				}
			},
			"smallEvents:pet.stories.loseTime",
			"app:adventure.event.fields.timeLost"
		]
	])("tells %s with the Discord story and its effect", async (packet, story, effect) => {
		const onContinue = jest.fn();
		await render(<AutomaticSmallEventOutcome outcome={packet as SmallEventResultRes} onContinue={onContinue} />);

		expect(screen.getByText(story)).toBeTruthy();
		expect(screen.getByText(effect)).toBeTruthy();
		await fireEvent.press(screen.getByText("app:adventure.smallEvent.continue"));
		expect(onContinue).toHaveBeenCalledTimes(1);
	});

	it.each([
		[
			"xp",
			"withGuild",
			"app:battle.monsterReward.guildXp",
			"+88"
		],
		[
			"xp",
			"solo",
			"app:adventure.event.fields.experience",
			"+88"
		],
		[
			"guildPoint",
			"soloWithGuild",
			"app:battle.monsterReward.guildPoints",
			"+88"
		],
		[
			"lostHealth",
			"solo",
			"app:adventure.event.fields.health",
			"\u221288"
		],
		[
			"lostMoney",
			"withGuild",
			"app:adventure.event.fields.money",
			"\u221288"
		]
	])("counts what the island gave or took (%s, %s)", async (emoteKey, surrounding, label, amount) => {
		await render(<AutomaticSmallEventOutcome outcome={{
			eventName: "SmallEventBonusGuildPVEIslandPacket",
			data: {
				event: 0, result: "success", surrounding, amount: 88, isExperienceGain: false, emoteKey
			}
		} as SmallEventResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText(label)).toBeTruthy();
		expect(screen.getByText(amount)).toBeTruthy();
	});

	it("tells a quiet road with the Discord story alone", async () => {
		await render(<AutomaticSmallEventOutcome outcome={{
			eventName: "SmallEventDoNothingPacket", data: {}
		} as SmallEventResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText("smallEvents:doNothing.stories")).toBeTruthy();
		expect(screen.queryByTestId("event-effect")).toBeNull();
	});

	it("shows the astronomer searching, then completes the same story with what they see", async () => {
		jest.useFakeTimers();
		const onContinue = jest.fn();
		await render(<AutomaticSmallEventOutcome outcome={{
			eventName: "SmallEventSpacePacket",
			data: {
				telescopeGiven: true,
				agenda: [],
				questReward: {
					money: 50, experience: 50
				}
			}
		} as unknown as SmallEventResultRes} onContinue={onContinue} />);

		expect(screen.getByText(/smallEvents:space\.search/)).toBeTruthy();
		expect(screen.getByRole("button", { disabled: true })).toBeTruthy();
		expect(screen.queryByTestId("event-effect")).toBeNull();

		await act(() => jest.advanceTimersByTime(3_000));

		expect(screen.getByText(/smallEvents:space\.telescopeGift/)).toBeTruthy();
		expect(screen.getAllByTestId("event-effect")).toHaveLength(3);
		await fireEvent.press(screen.getByText("app:adventure.smallEvent.continue"));
		expect(onContinue).toHaveBeenCalledTimes(1);
		jest.useRealTimers();
	});

	it("shows what the crater of a fireball holds", async () => {
		await render(<AutomaticSmallEventOutcome outcome={{
			eventName: "SmallEventCraterPacket",
			data: {
				road: {
					startMapId: 1, endMapId: 2
				},
				loot: [
					{
						materialId: 70, quantity: 2
					}
				]
			}
		} as unknown as SmallEventResultRes} onContinue={jest.fn()} />);

		expect(screen.getByText(/smallEvents:crater\.stories/)).toBeTruthy();
		expect(screen.getByText("+2")).toBeTruthy();
	});
});
