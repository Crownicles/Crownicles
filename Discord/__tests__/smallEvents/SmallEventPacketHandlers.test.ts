import {
	afterEach, beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/smallEvents/advanceTime";
import "../../src/packetHandlers/handlers/smallEvents/bigBad";
import "../../src/packetHandlers/handlers/smallEvents/boatAdvice";
import "../../src/packetHandlers/handlers/smallEvents/doNothing";
import "../../src/packetHandlers/handlers/smallEvents/farmer";
import "../../src/packetHandlers/handlers/smallEvents/findItem";
import "../../src/packetHandlers/handlers/smallEvents/findPotion";
import "../../src/packetHandlers/handlers/smallEvents/haunted";
import "../../src/packetHandlers/handlers/smallEvents/outcomeTimeGain";
import "../../src/packetHandlers/handlers/smallEvents/smallBad";
import "../../src/packetHandlers/handlers/smallEvents/staffMember";
import "../../src/packetHandlers/handlers/smallEvents/ultimateFoodMerchant";
import "../../src/packetHandlers/handlers/smallEvents/botFacts";
import "../../src/packetHandlers/handlers/smallEvents/class";
import "../../src/packetHandlers/handlers/smallEvents/dwarfPetFan";
import "../../src/packetHandlers/handlers/smallEvents/findMaterial";
import "../../src/packetHandlers/handlers/smallEvents/findMission";
import "../../src/packetHandlers/handlers/smallEvents/findPet";
import "../../src/packetHandlers/handlers/smallEvents/infoFight";
import "../../src/packetHandlers/handlers/smallEvents/interactOtherPlayers";
import "../../src/packetHandlers/handlers/smallEvents/leagueReward";
import "../../src/packetHandlers/handlers/smallEvents/petDropToken";
import "../../src/packetHandlers/handlers/smallEvents/space";
import "../../src/packetHandlers/handlers/smallEvents/winEnergy";
import "../../src/packetHandlers/handlers/smallEvents/winEnergyOnIsland";
import "../../src/packetHandlers/handlers/smallEvents/winGuildXP";
import "../../src/packetHandlers/handlers/smallEvents/winHealth";
import "../../src/packetHandlers/handlers/smallEvents/winPersonalXP";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventAdvanceTimePacket } from "../../../Lib/src/packets/smallEvents/SmallEventAdvanceTimePacket";
import { SmallEventBigBadPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket";
import { SmallEventBigBadKind } from "../../../Lib/src/types/SmallEventBigBadKind";
import { SmallEventBoatAdvicePacket } from "../../../Lib/src/packets/smallEvents/SmallEventBoatAdvicePacket";
import { SmallEventDoNothingPacket } from "../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import { SmallEventFarmerPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFarmerPacket";
import { SmallEventFindItemPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindItemPacket";
import { SmallEventFindPotionPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindPotionPacket";
import { SmallEventHauntedPacket } from "../../../Lib/src/packets/smallEvents/SmallEventHauntedPacket";
import { SmallEventOutcomeTimeGainPacket } from "../../../Lib/src/packets/smallEvents/SmallEventOutcomeTimeGainPacket";
import {
	SmallEventBadIssue, SmallEventSmallBadPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import { SmallEventStaffMemberPacket } from "../../../Lib/src/packets/smallEvents/SmallEventStaffMemberPacket";
import { SmallEventUltimateFoodMerchantPacket } from "../../../Lib/src/packets/smallEvents/SmallEventUltimateFoodMerchantPacket";
import { SmallEventWinEnergyPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinEnergyPacket";
import { SmallEventWinEnergyOnIslandPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinEnergyOnIslandPacket";
import { SmallEventWinGuildXPPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinGuildXPPacket";
import { SmallEventWinHealthPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinHealthPacket";
import { SmallEventWinPersonalXPPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinPersonalXPPacket";
import { SmallEventBotFactsPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBotFactsPacket";
import { SmallEventClassPacket } from "../../../Lib/src/packets/smallEvents/SmallEventClassPacket";
import { SmallEventDwarfPetFanPacket } from "../../../Lib/src/packets/smallEvents/SmallEventDwarfPetFanPacket";
import { SmallEventFindMaterialPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindMaterialPacket";
import { SmallEventFindMissionPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindMissionPacket";
import { SmallEventFindPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import { SmallEventInfoFightPacket } from "../../../Lib/src/packets/smallEvents/SmallEventInfoFightPacket";
import { SmallEventInteractOtherPlayersPacket } from "../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import { SmallEventLeagueRewardPacket } from "../../../Lib/src/packets/smallEvents/SmallEventLeagueReward";
import { SmallEventPetDropTokenPacket } from "../../../Lib/src/packets/smallEvents/SmallEventPetDropTokenPacket";
import {
	SmallEventSpaceInitialPacket, SmallEventSpaceResultPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { ClassKind } from "../../../Lib/src/types/ClassKind";
import { MaterialRarity } from "../../../Lib/src/types/MaterialRarity";
import { MissionType } from "../../../Lib/src/types/CompletedMission";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { Effect } from "../../../Lib/src/types/Effect";
import {
	dispatch, embedsOf, fakeCommand, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

afterEach(() => {
	vi.restoreAllMocks();
	setupRendering();
});

/**
 * Draws of the random texts: the first, middle and last story of each list are displayed
 */
const DRAWS = [0, 0.5, 0.999];

/**
 * Small events whose whole outcome is a story, each with the icon of the small event and the texts the player must read
 */
const SMALL_EVENTS: [CrowniclesPacket, keyof typeof CrowniclesIcons.smallEvents, string[]][] = [
	[makePacket(SmallEventAdvanceTimePacket, { amount: 90 }), "advanceTime", ["1 heure et 30 minutes"]],
	[makePacket(SmallEventBoatAdvicePacket, {}), "boatAdvice", []],
	[makePacket(SmallEventBotFactsPacket, {
		information: "levelMean", infoNumber: 12
	}), "botFacts", ["**niveau 12**"]],
	[makePacket(SmallEventClassPacket, {
		classKind: "other" as ClassKind, interactionName: "winHealth", amount: 7
	}), "class", ["**7"]],
	[makePacket(SmallEventDoNothingPacket, {}), "doNothing", []],
	[makePacket(SmallEventDwarfPetFanPacket, { interactionName: "noPet" }), "dwarfPetFan", ["Talvar"]],
	[makePacket(SmallEventFarmerPacket, {
		interactionName: "salad", amount: 1
	}), "farmer", ["**une salade**"]],
	[makePacket(SmallEventFarmerPacket, {
		interactionName: "salad", amount: 4
	}), "farmer", ["**4 salades**"]],
	[makePacket(SmallEventFarmerPacket, { interactionName: "item" }), "farmer", []],
	[makePacket(SmallEventFindItemPacket, {}), "findItem", []],
	[makePacket(SmallEventFindMaterialPacket, {
		materialId: "1", materialType: "wood", materialRarity: MaterialRarity.COMMON, quantity: 2
	}), "findMaterial", ["2×"]],
	[makePacket(SmallEventFindMissionPacket, {
		mission: {
			missionId: "doReports", missionObjective: 3, missionVariant: 0, numberDone: 0, missionType: MissionType.NORMAL
		}
	}), "findMission", ["3"]],
	[makePacket(SmallEventFindPetPacket, {
		isPetReceived: true, petIsReceivedByGuild: false, petTypeID: 1, petSex: "m", isPetFood: false
	}), "findPet", ["Chien"]],
	[makePacket(SmallEventFindPotionPacket, {}), "findPotion", []],
	[makePacket(SmallEventHauntedPacket, {}), "haunted", []],
	[makePacket(SmallEventInfoFightPacket, {}), "infoFight", ["Sir Rowan"]],
	[makePacket(SmallEventInteractOtherPlayersPacket, {}), "interactOtherPlayers", []],
	[makePacket(SmallEventLeagueRewardPacket, {
		rewardToday: false, leagueId: 1, money: 321, xp: 100, nextRewardDate: 1_780_000_000_000, enoughFights: true
	}), "leagueReward", ["**321**"]],
	// The text of the outcome that gave the time gain, then the time gained
	[makePacket(SmallEventOutcomeTimeGainPacket, {
		amount: 60, eventId: 23, possibilityId: "help", outcomeId: "10"
	}), "outcomeTimeGain", ["À l'arrière du chariot des comédiens", "Vous avez gagné **1 heure ⌛** sur votre trajet."]],
	[makePacket(SmallEventPetDropTokenPacket, {
		petTypeId: 1, petSex: "m", ownerKeycloakId: "Owner-keycloak-id"
	}), "petDropToken", ["**jeton**"]],
	[makePacket(SmallEventSmallBadPacket, {
		amount: 15, issue: SmallEventBadIssue.HEALTH
	}), "smallBad", ["15"]],
	[makePacket(SmallEventSmallBadPacket, {
		amount: 60, issue: SmallEventBadIssue.MONEY
	}), "smallBad", ["60"]],
	[makePacket(SmallEventSmallBadPacket, {
		amount: 90, issue: SmallEventBadIssue.TIME, effectId: Effect.SLEEPING.id
	}), "smallBad", ["**1 heure et 30 minutes**"]],
	[makePacket(SmallEventSmallBadPacket, {
		amount: 90, issue: SmallEventBadIssue.TIME, effectId: Effect.OCCUPIED.id
	}), "smallBad", ["**1 heure et 30 minutes**"]],
	[makePacket(SmallEventSpaceInitialPacket, {}), "space", ["ciel"]],
	[makePacket(SmallEventStaffMemberPacket, {}), "staffMember", []],
	[makePacket(SmallEventUltimateFoodMerchantPacket, {
		interactionName: "ultimateFood", amount: 2
	}), "ultimateFoodMerchant", ["**2 soupes ultimes**"]],
	[makePacket(SmallEventUltimateFoodMerchantPacket, { interactionName: "fullUltimateFood" }), "ultimateFoodMerchant", ["plus la moindre place"]],
	[makePacket(SmallEventWinEnergyPacket, {}), "winEnergy", []],
	[makePacket(SmallEventWinEnergyOnIslandPacket, { amount: 25 }), "winEnergyOnIsland", []],
	[makePacket(SmallEventWinGuildXPPacket, {
		amount: 70, guildName: "TheGuild"
	}), "winGuildXP", ["TheGuild", "70"]],
	[makePacket(SmallEventWinHealthPacket, { amount: 35 }), "winHealth", ["35"]],
	[makePacket(SmallEventWinPersonalXPPacket, { amount: 45 }), "winPersonalXP", ["45"]]
];

describe("story small events", () => {
	it("completes the encounter with the oracle once the sky is read", async () => {
		const { interaction, context } = fakeCommand("Traveller");
		Object.assign(interaction, { fetchReply: () => Promise.resolve({ embeds: [{ data: { description: "ICON La rencontre." } }] }) });
		await dispatch(context, makePacket(SmallEventSpaceResultPacket, {
			chosenEvent: "nextFullMoon", values: { mainValue: 5 }, sceneries: ["desert"]
		}));
		const description = embedsOf(singleMessage(interaction))[0].description;
		expect(description).toContain("La rencontre.");
		expect(description).toContain("5 jours");
	});

	it("separates the merchant's gift from the extra coins without a third amount", async () => {
		const { interaction, context } = fakeCommand("Traveller");
		await dispatch(context, makePacket(SmallEventUltimateFoodMerchantPacket, {
			interactionName: "money", amount: 110, moneyBlessingBonus: 10
		}));
		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.description).toContain(`**100** ${CrowniclesIcons.unitValues.money}`);
		expect(embed.description).toContain(`\n${CrowniclesIcons.blessingCommand.active} **Bourse dorée** : vous gagnez **10 ${CrowniclesIcons.unitValues.money}** de plus.`);
		expect(embed.description).not.toContain("110");
	});

	it("shows the hit and the wound as one addition, with no second loss or repeated total", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		const { interaction, context } = fakeCommand("Traveller");
		await dispatch(context, makePacket(SmallEventBigBadPacket, {
			kind: SmallEventBigBadKind.LIFE_LOSS, lifeLost: 41, receivedStory: "", moneyLost: 0,
			extraDamage: { affectionId: Effect.HURT.id, amount: 14 }
		}));

		const embeds = embedsOf(singleMessage(interaction));
		expect(embeds).toHaveLength(1);
		expect(embeds[0].description).toContain(`Vous perdez **27 + 14 ${CrowniclesIcons.unitValues.lostHealth}**.\n${CrowniclesIcons.effects.hurt} **Blessé** augmente les dégâts subis.`);
		expect(embeds[0].description?.match(/\d+/gu)).toEqual(["27", "14"]);
	});

	it.each(SMALL_EVENTS)("%o is told in the report journal of the player", async (packet, smallEventId, expectedTexts) => {
		for (const draw of DRAWS) {
			vi.spyOn(Math, "random").mockReturnValue(draw);
			const {
				interaction, context
			} = fakeCommand("Traveller");
			await dispatch(context, packet);

			const message = singleMessage(interaction);
			expect(message.method).toBe("editReply");
			const [embed] = embedsOf(message);
			expect(embed.author?.name).toContain("Traveller");
			expect(embed.description?.startsWith(CrowniclesIcons.smallEvents[smallEventId])).toBe(true);
			// Durations are formatted with non-breaking spaces
			const description = embed.description?.replace(/[\u00a0\u202f]/g, " ");
			for (const expected of expectedTexts) {
				expect(description).toContain(expected);
			}
		}
	});
});
