import {
	afterEach, beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import "../../src/packetHandlers/handlers/smallEvents/advanceTime";
import "../../src/packetHandlers/handlers/smallEvents/arenaVeteran";
import "../../src/packetHandlers/handlers/smallEvents/badPet";
import "../../src/packetHandlers/handlers/smallEvents/bigBad";
import "../../src/packetHandlers/handlers/smallEvents/botFacts";
import "../../src/packetHandlers/handlers/smallEvents/class";
import "../../src/packetHandlers/handlers/smallEvents/crater";
import "../../src/packetHandlers/handlers/smallEvents/doNothing";
import "../../src/packetHandlers/handlers/smallEvents/dwarfPetFan";
import "../../src/packetHandlers/handlers/smallEvents/expeditionAdvice";
import "../../src/packetHandlers/handlers/smallEvents/farmer";
import "../../src/packetHandlers/handlers/smallEvents/findItem";
import "../../src/packetHandlers/handlers/smallEvents/findMaterial";
import "../../src/packetHandlers/handlers/smallEvents/findMission";
import "../../src/packetHandlers/handlers/smallEvents/findPet";
import "../../src/packetHandlers/handlers/smallEvents/findPotion";
import "../../src/packetHandlers/handlers/smallEvents/gardener";
import "../../src/packetHandlers/handlers/smallEvents/interactOtherPlayers";
import "../../src/packetHandlers/handlers/smallEvents/leagueReward";
import "../../src/packetHandlers/handlers/smallEvents/limoges";
import "../../src/packetHandlers/handlers/smallEvents/pet";
import "../../src/packetHandlers/handlers/smallEvents/petFood";
import "../../src/packetHandlers/handlers/smallEvents/reputation";
import "../../src/packetHandlers/handlers/smallEvents/smallBad";
import "../../src/packetHandlers/handlers/smallEvents/space";
import "../../src/packetHandlers/handlers/smallEvents/staffMember";
import "../../src/packetHandlers/handlers/smallEvents/winGuildXP";
import "../../src/packetHandlers/handlers/smallEvents/winHealth";
import "../../src/packetHandlers/handlers/smallEvents/winPersonalXP";
import { readFileSync } from "fs";
import { resolve } from "path";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { KARMA_TIERS } from "../../../Lib/src/constants/KarmaConstants";
import { PetConstants } from "../../../Lib/src/constants/PetConstants";
import {
	GARDENER_INTERACTIONS, SEED_CONDITION_FAILURE
} from "../../../Lib/src/constants/PlantConstants";
import { SexTypeShort } from "../../../Lib/src/constants/StringConstants";
import {
	Language, LANGUAGE
} from "../../../Lib/src/Language";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { ReactionCollectorAltar } from "../../../Lib/src/packets/interaction/ReactionCollectorAltar";
import {
	ReactionCollectorBadPetReaction, ReactionCollectorBadPetSmallEvent
} from "../../../Lib/src/packets/interaction/ReactionCollectorBadPetSmallEvent";
import { ReactionCollectorEpicShopSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorEpicShopSmallEvent";
import { ReactionCollectorPetFoodSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorPetFoodSmallEvent";
import { ReactionCollectorShopSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorShopSmallEvent";
import { ReactionCollectorWitch } from "../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import { SmallEventAdvanceTimePacket } from "../../../Lib/src/packets/smallEvents/SmallEventAdvanceTimePacket";
import {
	ARENA_VETERAN_INTERACTIONS, SmallEventArenaVeteranPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import { SmallEventBadPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBadPetPacket";
import { SmallEventBigBadPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket";
import { SmallEventBotFactsPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBotFactsPacket";
import { SmallEventClassPacket } from "../../../Lib/src/packets/smallEvents/SmallEventClassPacket";
import { SmallEventCraterPacket } from "../../../Lib/src/packets/smallEvents/SmallEventCraterPacket";
import { SmallEventDoNothingPacket } from "../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import { SmallEventDwarfPetFanPacket } from "../../../Lib/src/packets/smallEvents/SmallEventDwarfPetFanPacket";
import {
	ExpeditionAdviceInteractionType, SmallEventExpeditionAdvicePacket
} from "../../../Lib/src/packets/smallEvents/SmallEventExpeditionAdvicePacket";
import { SmallEventFarmerPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFarmerPacket";
import { SmallEventFindItemPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindItemPacket";
import { SmallEventFindMaterialPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindMaterialPacket";
import { SmallEventFindMissionPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindMissionPacket";
import { SmallEventFindPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import { SmallEventFindPotionPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFindPotionPacket";
import { SmallEventGardenerPacket } from "../../../Lib/src/packets/smallEvents/SmallEventGardenerPacket";
import {
	InteractOtherPlayerInteraction, SmallEventInteractOtherPlayersPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import { SmallEventLeagueRewardPacket } from "../../../Lib/src/packets/smallEvents/SmallEventLeagueReward";
import { SmallEventLimogesPacket } from "../../../Lib/src/packets/smallEvents/SmallEventLimogesPacket";
import { SmallEventPetFoodPacket } from "../../../Lib/src/packets/smallEvents/SmallEventPetFoodPacket";
import { SmallEventPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventPetPacket";
import { SmallEventReputationPacket } from "../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";
import {
	SmallEventBadIssue, SmallEventSmallBadPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import { SmallEventSpacePacket } from "../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { SmallEventStaffMemberPacket } from "../../../Lib/src/packets/smallEvents/SmallEventStaffMemberPacket";
import { SmallEventWinGuildXPPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinGuildXPPacket";
import { SmallEventWinHealthPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinHealthPacket";
import { SmallEventWinPersonalXPPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWinPersonalXPPacket";
import { ClassKind } from "../../../Lib/src/types/ClassKind";
import { MaterialRarity } from "../../../Lib/src/types/MaterialRarity";
import { MissionType } from "../../../Lib/src/types/CompletedMission";
import { Scenery } from "../../../Lib/src/types/Biome";
import { Effect } from "../../../Lib/src/types/Effect";
import { SmallEventBigBadKind } from "../../../Lib/src/types/SmallEventBigBadKind";
import { RandomUtils } from "../../../Lib/src/utils/RandomUtils";
import i18n from "../../src/translations/i18n";
import {
	answeredClick, collectorPacket, dispatch, expectFullyTranslated, fakeCommand, mainItem, RenderedMessage, renderedText, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

type TranslationNode = { [key: string]: TranslationNode | string[] };

const SEXES: SexTypeShort[] = ["m", "f"];
const LAST_TEXT = 0.999;

// Pets whose name has the same gender in every language with gendered texts
const DOG = 1;
const TURTLE = 14;

/**
 * Keys of the common texts a scenery completes, each with the sceneries that do
 */
function sceneriesByKey(node: TranslationNode, path: string[] = []): Map<string, Scenery[]> {
	const children = Object.entries(node);
	if (children.some(([, value]) => Array.isArray(value))) {
		return new Map([[path.join("."), children.map(([scenery]) => scenery as Scenery)]]);
	}
	return new Map(children.flatMap(([key, value]) => [...sceneriesByKey(value as TranslationNode, [...path, key])]));
}

const SCENERIES_BY_KEY = sceneriesByKey(JSON.parse(readFileSync(resolve(__dirname, "../../../Lang/fr/smallEventsSceneries.json"), "utf8")));
const ALL_SCENERIES = [...new Set([...SCENERIES_BY_KEY.values()].flat())];

/**
 * Last part of the keys starting with a prefix, without their gender: the variants of a small event a scenery completes
 */
function variantsOf(prefix: string): string[] {
	return [...new Set([...SCENERIES_BY_KEY.keys()]
		.filter(key => key.startsWith(`${prefix}.`))
		.map(key => key.slice(prefix.length + 1)
			.replace(/_(?:m|f|male|female)$/u, "")))];
}

function interaction(playerInteraction: InteractOtherPlayerInteraction, effectId: string = Effect.NO_EFFECT.id): SmallEventInteractOtherPlayersPacket {
	return makePacket(SmallEventInteractOtherPlayersPacket, {
		keycloakId: "Other-keycloak-id",
		playerInteraction,
		data: {
			level: 10, classId: 1, weaponId: 1, armorId: 1, potionId: 1, objectId: 1, effectId
		}
	});
}

const SHOP_OFFER = {
	item: mainItem(ItemCategory.WEAPON, 1, {}), price: 120
};

/**
 * Every small event with a text a scenery completes, in every variant that has one
 */
const SMALL_EVENTS: (() => CrowniclesPacket)[] = [
	(): CrowniclesPacket => makePacket(SmallEventDoNothingPacket, {}),
	(): CrowniclesPacket => makePacket(SmallEventAdvanceTimePacket, { amount: 90 }),
	...[SmallEventBadIssue.HEALTH, SmallEventBadIssue.MONEY].map(issue => (): CrowniclesPacket => makePacket(SmallEventSmallBadPacket, {
		amount: 15, issue
	})),
	...[Effect.SLEEPING.id, Effect.OCCUPIED.id].map(effectId => (): CrowniclesPacket => makePacket(SmallEventSmallBadPacket, {
		amount: 90, issue: SmallEventBadIssue.TIME, effectId
	})),
	(): CrowniclesPacket => makePacket(SmallEventBigBadPacket, {
		kind: SmallEventBigBadKind.LIFE_LOSS, lifeLost: 20, receivedStory: "", moneyLost: 0
	}),
	...variantsOf("bigBad.alterationStories").map(receivedStory => (): CrowniclesPacket => makePacket(SmallEventBigBadPacket, {
		kind: SmallEventBigBadKind.ALTERATION, lifeLost: 0, receivedStory, moneyLost: 0, effectId: Effect.HURT.id
	})),
	(): CrowniclesPacket => makePacket(SmallEventLimogesPacket, {
		questionId: "journeyInvitation", shouldHaveAccepted: true, isSuccess: false
	}),
	(): CrowniclesPacket => makePacket(SmallEventInteractOtherPlayersPacket, {}),
	...variantsOf("interactOtherPlayers.effect").map(effectId => (): CrowniclesPacket => interaction(InteractOtherPlayerInteraction.EFFECT, effectId)),
	(): CrowniclesPacket => interaction(InteractOtherPlayerInteraction.GOOD_KARMA),
	...Object.values(KARMA_TIERS).map(tier => (): CrowniclesPacket => makePacket(SmallEventReputationPacket, { tier })),
	(): CrowniclesPacket => makePacket(SmallEventLeagueRewardPacket, {
		rewardToday: false, leagueId: 1, money: 100, xp: 100, nextRewardDate: Date.now(), enoughFights: true
	}),
	(): CrowniclesPacket => makePacket(SmallEventWinGuildXPPacket, {
		amount: 70, guildName: "TheGuild"
	}),
	(): CrowniclesPacket => makePacket(SmallEventWinHealthPacket, { amount: 3 }),
	(): CrowniclesPacket => makePacket(SmallEventWinPersonalXPPacket, { amount: 45 }),
	(): CrowniclesPacket => makePacket(SmallEventStaffMemberPacket, {}),
	(): CrowniclesPacket => makePacket(SmallEventSpacePacket, {
		telescopeGiven: false, agenda: []
	}),
	(): CrowniclesPacket => makePacket(SmallEventCraterPacket, {
		road: {
			startMapId: 1, endMapId: 2
		}, loot: []
	}),
	(): CrowniclesPacket => makePacket(SmallEventBotFactsPacket, {
		information: "levelMean", infoNumber: 12
	}),
	(): CrowniclesPacket => makePacket(SmallEventFindPotionPacket, {}),
	(): CrowniclesPacket => makePacket(SmallEventFindItemPacket, {}),
	(): CrowniclesPacket => makePacket(SmallEventFindMissionPacket, {
		mission: {
			missionId: "doReports", missionObjective: 3, missionVariant: 0, numberDone: 0, missionType: MissionType.NORMAL
		}
	}),
	...SEXES.flatMap(petSex => [
		...["givePetPlayer", "givePetGuild", "noFood"].map(outcome => (): CrowniclesPacket => makePacket(SmallEventFindPetPacket, {
			isPetReceived: outcome !== "noFood", petIsReceivedByGuild: outcome === "givePetGuild", petTypeID: petSex === "m" ? DOG : TURTLE, petSex, isPetFood: false
		})),
		...variantsOf("pet.stories").map(interactionName => (): CrowniclesPacket => makePacket(SmallEventPetPacket, {
			interactionName, petTypeId: 1, petSex, petNickname: undefined, randomPetTypeId: 2, randomPetSex: "m", amount: 5, food: PetConstants.PET_FOOD.COMMON_FOOD
		})),
		...variantsOf("petFood.intro").map(foodType => (): CrowniclesPacket => collectorPacket(new ReactionCollectorPetFoodSmallEvent(foodType, petSex))),
		...variantsOf("petFood.outcomes").map(outcome => (): CrowniclesPacket => makePacket(SmallEventPetFoodPacket, {
			outcome, foodType: "meat", loveChange: 1, timeLost: 5, petSex
		})),
		(): CrowniclesPacket => collectorPacket(new ReactionCollectorBadPetSmallEvent({
			petId: 1, sex: petSex
		}, [Object.assign(new ReactionCollectorBadPetReaction(), { id: "plead" })])),
		(): CrowniclesPacket => makePacket(SmallEventBadPetPacket, {
			loveLost: 0, interactionType: "hide", petId: 1, sex: petSex
		})
	]),
	...variantsOf("petFood.foodNames").map(foodType => (): CrowniclesPacket => makePacket(SmallEventPetFoodPacket, {
		outcome: "found_by_pet", foodType, loveChange: 0, petSex: "m"
	})),
	...variantsOf("class").map(variant => (): CrowniclesPacket => makePacket(SmallEventClassPacket, {
		classKind: variant.split(".")[0] as ClassKind, interactionName: variant.split(".")[1], amount: 10
	})),
	...variantsOf("findMaterial.typesStories").map(materialType => (): CrowniclesPacket => makePacket(SmallEventFindMaterialPacket, {
		materialId: "1", materialType, materialRarity: MaterialRarity.COMMON, quantity: 2
	})),
	(): CrowniclesPacket => makePacket(SmallEventDwarfPetFanPacket, { interactionName: "noPet" }),
	(): CrowniclesPacket => makePacket(SmallEventExpeditionAdvicePacket, {
		alreadyHasTalisman: true, talismanGiven: false, petInExpedition: false, interactionType: ExpeditionAdviceInteractionType.ADVICE
	}),
	(): CrowniclesPacket => makePacket(SmallEventExpeditionAdvicePacket, {
		alreadyHasTalisman: true, talismanGiven: false, petInExpedition: true, interactionType: ExpeditionAdviceInteractionType.EXPEDITION_BONUS,
		bonusPoints: 50, bonusItem: SHOP_OFFER.item, petTypeId: 1, petSex: "m"
	}),
	(): CrowniclesPacket => makePacket(SmallEventFarmerPacket, {
		interactionName: "salad", amount: 2
	}),
	...["item", "itemNoGuild"].map(interactionName => (): CrowniclesPacket => makePacket(SmallEventFarmerPacket, { interactionName })),
	...[true, false].map(isFirstEncounter => (): CrowniclesPacket => makePacket(SmallEventGardenerPacket, {
		interactionName: GARDENER_INTERACTIONS.ADVICE, plantId: 0, materialId: 0, cost: 0, conditionKey: SEED_CONDITION_FAILURE.NEED_GARDEN, isFirstEncounter
	})),
	...[0, 1, 2].map(tokens => (): CrowniclesPacket => makePacket(SmallEventArenaVeteranPacket, {
		interaction: ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW, levelTooLow: {
			playerLevel: 12, tokens
		}
	})),
	(): CrowniclesPacket => makePacket(SmallEventArenaVeteranPacket, {
		interaction: ARENA_VETERAN_INTERACTIONS.REMINDER, stepId: "arenaFights", objectives: [
			{
				done: 9, required: 15
			}
		]
	}),
	(): CrowniclesPacket => makePacket(SmallEventArenaVeteranPacket, { interaction: ARENA_VETERAN_INTERACTIONS.ADVICE }),
	(): CrowniclesPacket => collectorPacket(new ReactionCollectorAltar([100], {
		amount: 500, threshold: 1000
	}, false)),
	(): CrowniclesPacket => collectorPacket(new ReactionCollectorWitch([{ id: "bat" }])),
	(): CrowniclesPacket => collectorPacket(new ReactionCollectorShopSmallEvent(SHOP_OFFER)),
	(): CrowniclesPacket => collectorPacket(new ReactionCollectorEpicShopSmallEvent({
		...SHOP_OFFER, tip: false
	}))
];

/**
 * Outcomes of a choice, displayed through the click of the player
 */
const CHOICE_OUTCOMES = [SmallEventLimogesPacket, SmallEventPetFoodPacket, SmallEventBadPetPacket];

async function render(packet: CrowniclesPacket, lng: Language): Promise<RenderedMessage> {
	const command = fakeCommand("Traveller", lng);
	if (!CHOICE_OUTCOMES.some(outcome => packet instanceof outcome)) {
		await dispatch(command.context, packet);
		return singleMessage(command.interaction);
	}
	const {
		click, context
	} = answeredClick(command, "choice");
	await dispatch(context, packet);
	return singleMessage(click);
}

beforeAll(() => {
	setupRendering();
});

afterEach(() => {
	vi.restoreAllMocks();
	setupRendering();
});

describe("texts of the small events that depend on the place", () => {
	it.each(LANGUAGE.LANGUAGES)("are all told in %s, without any raw text", async lng => {
		const askedKeys = new Set<string>();
		const { exists } = i18n;
		vi.spyOn(i18n, "exists").mockImplementation((key, language) => {
			askedKeys.add(key);
			return exists(key, language);
		});

		for (const buildPacket of SMALL_EVENTS) {
			for (const scenery of ALL_SCENERIES) {
				for (const isShopkeeperMale of [true, false]) {
					vi.spyOn(Math, "random").mockReturnValue(LAST_TEXT);
					vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(isShopkeeperMale);
					const packet = Object.assign(buildPacket(), { sceneries: [scenery] });
					const message = await render(packet, lng);
					expectFullyTranslated(message);
					expect(renderedText(message), scenery).not.toMatch(/undefined|\{\{|\$t\(|smallEventsSceneries/u);
				}
			}
		}

		// A language without a singular form, like Indonesian, never asks for the "_one" texts that the French reference requires
		const hasSingular = new Intl.PluralRules(lng).resolvedOptions().pluralCategories.includes("one");
		const usedKeys = [...SCENERIES_BY_KEY].filter(([key]) => hasSingular || !key.endsWith("_one"));
		const neverTold = usedKeys.flatMap(([key, sceneries]) => sceneries
			.map(scenery => `smallEventsSceneries:${key}.${scenery}`)
			.filter(key => !askedKeys.has(key)));
		expect(neverTold).toEqual([]);
	});
});
