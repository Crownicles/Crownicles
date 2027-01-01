import {
	fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import { Platform } from "react-native";
import { PetExpeditionCollector } from "@/src/collectors/PetExpeditionCollector";
import { PetExpeditionOutcome } from "@/src/collectors/PetExpeditionOutcome";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	PetExpeditionCancelRes, PetExpeditionResolveRes, PetExpeditionStartedRes
} from "ws-packets/src/fromServer/pet/PetExpeditionRes";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr",
	tArray: (): string[] => [],
	t: (key: string, options?: Record<string, unknown>): string => {
		if (key.startsWith("app:expedition.stats.")) {
			return `${key}: ${options?.value}`;
		}
		return key.startsWith("commands:petExpedition.riskCategories.") ? "Mortel" : key === "app:expedition.locationName" ? String(options?.name) : key;
	}
} }));

const PET = {
	petTypeId: 1, petSex: "m" as const, petNickname: "Aster"
};
const OPTION = {
	id: "trip", displayDurationMinutes: 120, mapLocationId: 12, locationType: "forest", riskCategory: "moderate", difficultyCategory: "easy", rewardCategory: "meager", foodCost: 3
};

/** One destination, then the way to leave the pet at home. */
function choice(cancellationLoveLost?: number): ReactionCollectorCreation {
	return Object.assign(new ReactionCollectorCreation(), {
		id: "trip",
		endTime: Date.now() + 60_000,
		data: {
			type: "expeditionChoice",
			data: {
				pet: PET, expeditions: [OPTION], hasGuild: true, guildFoodAmount: 4, ...cancellationLoveLost === undefined ? {} : { cancellationLoveLost }
			}
		},
		reactions: [
			{
				type: "expeditionSelect", data: { expeditionId: "trip" }
			},
			{
				type: "expeditionCancel", data: {}
			}
		]
	});
}

describe("expedition collectors", () => {
	afterEach(() => jest.restoreAllMocks());

	it("shows every destination on one screen and starts only the one picked, on its Core reaction index", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "trip",
			endTime: Date.now() + 60_000,
			data: {
				type: "expeditionChoice",
				data: {
					pet: PET,
					expeditions: [
						OPTION, {
							...OPTION, id: "far", mapLocationId: 13, riskCategory: "extreme", displayDurationMinutes: 2 * 1_440 + 3 * 60, hasCloneTalismanBonus: true, hasBonusTokens: true
						}
					],
					hasGuild: true,
					guildFoodAmount: 4
				}
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "expeditionSelect", data: { expeditionId: "trip" }
				},
				{
					type: "expeditionSelect", data: { expeditionId: "far" }
				},
				{
					type: "expeditionCancel", data: {}
				}
			]
		});
		const onChoose = jest.fn();
		await render(<PetExpeditionCollector collector={collector} onChoose={onChoose} submitting={false} />);
		expect(screen.getByText("Commands:petExpedition.mapLocationExpeditions.12")).toBeTruthy();
		expect(screen.getAllByText("app:expedition.stats.risk: mortel")).toHaveLength(2);
		expect(screen.getAllByText("app:expedition.stats.terrain: commands:petExpedition.terrainCategories.easy")).toHaveLength(2);
		expect(screen.getAllByText("app:expedition.stats.reward: commands:petExpedition.rewardCategories.meager")).toHaveLength(2);
		expect(screen.getByText("app:expedition.cloneBonus")).toBeTruthy();
		expect(screen.getByText("commands:petExpedition.expeditionOption.bonusTokens")).toBeTruthy();
		expect(screen.getByText("app:adventure.duration.hours")).toBeTruthy();
		expect(screen.getByText("app:adventure.duration.daysHours")).toBeTruthy();
		expect(screen.getByText("app:expedition.provisions")).toBeTruthy();
		expect(screen.getByText("commands:petExpedition.chooseExpedition")).toBeTruthy();
		const told = String(screen.getByLabelText("commands:petExpedition.mapLocationExpeditions.13").props.accessibilityValue.text);
		expect(told).toContain("app:adventure.duration.daysHours, commands:petExpedition.foodCost");
		expect(told).toContain("app:expedition.stats.risk: mortel");
		expect(told).toContain("app:expedition.cloneBonus, commands:petExpedition.expeditionOption.bonusTokens");
		expect(screen.getByTestId("pet-impatience", { includeHiddenElements: true })).toBeTruthy();
		await fireEvent.press(screen.getByText("commands:petExpedition.selectPlaceholder"));
		expect(onChoose).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByLabelText("commands:petExpedition.mapLocationExpeditions.13"));
		expect(onChoose).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText("app:expedition.start"));
		expect(onChoose).toHaveBeenCalledTimes(1);
		expect(onChoose).toHaveBeenCalledWith(2);
	});

	it.each([
		{
			case: "the guild is short of food", hasGuild: true, guildFoodAmount: 2, warned: true
		},
		{
			case: "there is no guild", hasGuild: false, warned: true
		},
		{
			case: "the guild has enough", hasGuild: true, guildFoodAmount: 3, warned: false
		}
	])("warns before the departure when rations are missing: $case", async ({
		hasGuild, guildFoodAmount, warned
	}) => {
		await render(<PetExpeditionCollector collector={Object.assign(new ReactionCollectorCreation(), {
			id: "trip",
			endTime: Date.now() + 60_000,
			data: {
				type: "expeditionChoice",
				data: {
					pet: PET, expeditions: [OPTION], hasGuild, guildFoodAmount, noFoodRiskMultiplier: 3
				}
			},
			reactions: [
				{
					type: "expeditionSelect", data: { expeditionId: "trip" }
				}
			]
		})} onChoose={jest.fn()} submitting={false} />);
		expect(screen.queryByText("app:expedition.missingRations")).toBeNull();
		await fireEvent.press(screen.getByText("Commands:petExpedition.mapLocationExpeditions.12"));
		expect(screen.queryByText("app:expedition.missingRations") !== null).toBe(warned);
	});

	it.each([
		{
			case: "the pet forgives", cancellationLoveLost: 0
		},
		{ case: "the server is too old to tell the price" }
	])("leaves the pet at home at once when $case", async ({ cancellationLoveLost }) => {
		const onChoose = jest.fn();
		await render(<PetExpeditionCollector collector={choice(cancellationLoveLost)} onChoose={onChoose} submitting={false} />);
		expect(screen.queryByText("app:expedition.stay.silence")).toBeNull();
		await fireEvent.press(screen.getByText("app:expedition.stay.button"));
		expect(screen.queryByTestId("expedition-stay")).toBeNull();
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("tells what staying costs before the pet is left at home, and lets the player back to the destinations", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		const onChoose = jest.fn();
		await render(<PetExpeditionCollector collector={choice(15)} onChoose={onChoose} submitting={false} />);
		expect(screen.getByText("app:expedition.stay.silence")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:expedition.stay.button"));
		expect(screen.getByText("app:expedition.stay.title")).toBeTruthy();
		expect(screen.getByText("−15")).toBeTruthy();
		expect(onChoose).not.toHaveBeenCalled();

		await fireEvent.press(screen.getByText("app:expedition.stay.back"));
		await waitFor(() => expect(screen.queryByTestId("expedition-stay")).toBeNull());
		expect(onChoose).not.toHaveBeenCalled();

		await fireEvent.press(screen.getByText("app:expedition.stay.button"));
		await fireEvent.press(screen.getByText("app:expedition.stay.confirm"));
		await waitFor(() => expect(onChoose).toHaveBeenCalledWith(1));
	});

	it("requires confirmation before recalling a travelling pet", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "trip",
			endTime: Date.now() + 60_000,
			data: {
				type: "expeditionProgress",
				data: {
					pet: PET, locationType: "forest", mapLocationId: 12, returnTime: Date.now() + 120_000, riskCategory: "moderate"
				}
			},
			reactions: [
				{
					type: "expeditionRecall", data: {}
				}, {
					type: "expeditionClose", data: {}
				}
			]
		});
		const onChoose = jest.fn();
		await render(<PetExpeditionCollector collector={collector} onChoose={onChoose} submitting={false} />);
		await fireEvent.press(screen.getByText("app:expedition.recall"));
		expect(onChoose).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText("app:expedition.recall"));
		expect(screen.queryByText("app:expedition.confirmRecall")).toBeNull();
		await fireEvent.press(screen.getByText("app:expedition.recall"));
		expect(onChoose).not.toHaveBeenCalled();
		await fireEvent.press(screen.getByText("app:expedition.confirmRecall"));
		expect(onChoose).toHaveBeenCalledWith(0);
	});

	it("tells a costly cancellation with the pet's disappointment and the trust it lost", async () => {
		const packet = Object.assign(new PetExpeditionCancelRes(), {
			loveLost: 5,
			isFreeCancellation: false,
			pet: {
				...PET, petSex: "f" as const
			}
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "cancelled", packet
		}} onContinue={jest.fn()} />);
		expect(screen.getByTestId("pet-sulk", { includeHiddenElements: true })).toBeTruthy();
		expect(screen.getByText("app:expedition.stayed.sulking.text")).toBeTruthy();
		expect(screen.getByText("−5")).toBeTruthy();
	});

	it("takes it well when the cancellation was free", async () => {
		const packet = Object.assign(new PetExpeditionCancelRes(), {
			loveLost: 0, isFreeCancellation: true, pet: PET
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "cancelled", packet
		}} onContinue={jest.fn()} />);
		expect(screen.getByText("app:expedition.stayed.forgiven.text")).toBeTruthy();
		expect(screen.queryByTestId("event-effect")).toBeNull();
	});

	it("announces a departure with a toast, the pet page following the trip from there", async () => {
		const packet = Object.assign(new PetExpeditionStartedRes(), {
			success: true,
			expedition: {
				pet: PET, locationType: "forest", mapLocationId: 12, returnTime: Date.now() + 60_000, riskCategory: "low"
			},
			insufficientFood: true,
			insufficientFoodCause: "guildNoFood"
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "started", packet
		}} onContinue={jest.fn()} />);
		expect(screen.getByText("app:expedition.outcomes.started")).toBeTruthy();
		expect(screen.getByText("app:expedition.insufficientFood.guildNoFood")).toBeTruthy();
		expect(screen.queryByText("app:common.back")).toBeNull();
	});

	it.each([
		[
			32,
			40,
			"app:expedition.fasterThanPlanned"
		],
		[
			52,
			40,
			"app:expedition.slowerThanPlanned"
		],
		[
			42,
			40,
			null
		]
	])("tells a trip of %i minutes announced as %i when the pet's speed explains it", async (durationMinutes, originalDisplayDurationMinutes, notice) => {
		const packet = Object.assign(new PetExpeditionStartedRes(), {
			success: true,
			originalDisplayDurationMinutes,
			expedition: {
				pet: PET, durationMinutes, locationType: "forest", mapLocationId: 12
			}
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "started", packet
		}} onContinue={jest.fn()} />);
		expect(screen.queryByText(/ThanPlanned/) === null).toBe(notice === null);
		if (notice) {
			expect(screen.getByText(notice)).toBeTruthy();
		}
	});

	it("displays the granted rewards without applying another partial-success multiplier", async () => {
		const packet = Object.assign(new PetExpeditionResolveRes(), {
			success: true,
			partialSuccess: true,
			totalFailure: false,
			pet: PET,
			expedition: {
				locationType: "forest", mapLocationId: 12
			},
			rewards: {
				money: 53, experience: 29, points: 37, tokens: 2
			},
			loveChange: 3,
			petLikedExpedition: true
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "resolved", packet
		}} onContinue={jest.fn()} />);
		expect(screen.getByText("+29")).toBeTruthy();
		expect(screen.getByText("+37")).toBeTruthy();
		expect(screen.getByText("app:expedition.resolvedTitles.partial")).toBeTruthy();
		expect(screen.getByText("commands:petExpedition.partialSuccesscommands:petExpedition.loveChangePartialPositivecommands:petExpedition.petLikedExpedition")).toBeTruthy();
	});

	it("names the equipment brought back among the gains and leads straight to it", async () => {
		const onContinue = jest.fn();
		const packet = Object.assign(new PetExpeditionResolveRes(), {
			success: true,
			partialSuccess: false,
			totalFailure: false,
			pet: PET,
			expedition: {
				locationType: "forest", mapLocationId: 12
			},
			rewards: {
				money: 20, experience: 35, points: 10, itemGiven: true
			},
			loveChange: 10
		});
		await render(<PetExpeditionOutcome outcome={{
			kind: "resolved", packet
		}} onContinue={onContinue} />);
		expect(screen.getByText("app:expedition.itemFound")).toBeTruthy();
		expect(screen.queryByTestId("detail-sheet-backdrop")).toBeNull();
		await fireEvent.press(screen.getByText("app:expedition.seeItem"));
		expect(onContinue).toHaveBeenCalledTimes(1);
	});
});
