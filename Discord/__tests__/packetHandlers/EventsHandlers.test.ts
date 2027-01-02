import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/EventsHandlers";
import "../../src/packetHandlers/handlers/ItemHandler";
import { ItemFoundPacket } from "../../../Lib/src/packets/events/ItemFoundPacket";
import {
	ItemCategory, ItemNature
} from "../../../Lib/src/constants/ItemConstants";
import { MessageFlags } from "discord.js";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { LANGUAGE } from "../../../Lib/src/Language";
import { CommandReportChooseDestinationRes } from "../../../Lib/src/packets/commands/CommandReportPacket";
import { GuildLevelUpPacket } from "../../../Lib/src/packets/events/GuildLevelUpPacket";
import { MissionsCompletedPacket } from "../../../Lib/src/packets/events/MissionsCompletedPacket";
import { MissionsExpiredPacket } from "../../../Lib/src/packets/events/MissionsExpiredPacket";
import { PlayerDeathPacket } from "../../../Lib/src/packets/events/PlayerDeathPacket";
import { PlayerDebtRepayablePacket } from "../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import { CommandRespawnPacketReq } from "../../../Lib/src/packets/commands/CommandRespawnPacket";
import { PlayerAlterationEndedPacket } from "../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerHealthAffectedPacket } from "../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { PlayerAffectionHealthLostPacket } from "../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import {
	ALTERATION_END_CAUSES, ALTERATION_REMEDIES, COOKED_REMEDIES
} from "../../../Lib/src/constants/AlterationConstants";
import { REMEDY_SOURCES } from "../../../Lib/src/constants/AffectionSheetConstants";
import { PlayerAffectionFallenPacket } from "../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { PlayerLeavePveIslandPacket } from "../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import { KingChallengeTierReachedPacket } from "../../../Lib/src/packets/events/KingChallengeTierReachedPacket";
import { QuestUpdatedPacket } from "../../../Lib/src/packets/events/QuestUpdatedPacket";
import { PlayerLevelUpPacket } from "../../../Lib/src/packets/events/PlayerLevelUpPacket";
import { PlayerReceivePetPacket } from "../../../Lib/src/packets/events/PlayerReceivePetPacket";
import { RoyalLetterPacket } from "../../../Lib/src/packets/events/RoyalLetterPacket";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { GiveFoodToGuildPacket } from "../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { NoFoodSpaceInGuildPacket } from "../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import {
	CompletedMission, MissionType
} from "../../../Lib/src/types/CompletedMission";
import {
	COOKING_RECIPES_QUEST_SOURCES, QUEST_IDS, QUEST_UPDATE_KINDS, QuestConstants, QuestUpdateKind
} from "../../../Lib/src/constants/QuestConstants";
import { RecipeDiscoverySource } from "../../../Lib/src/constants/CookingConstants";
import { CollectionQuestProgress } from "../../../Lib/src/types/QuestProgress";
import { TokensConstants } from "../../../Lib/src/constants/TokensConstants";
import { PetConstants } from "../../../Lib/src/constants/PetConstants";
import { PetFood } from "../../../Lib/src/types/PetFood";
import {
	answeredClick, clickOn, dispatch, embedsOf, ERROR_COLOR, fakeClick, fakeCommand, FakeInteraction, RenderedEmbed, RenderedMessage, setupRendering,
	singleMessage, sentPackets, fakeUser, supportItem
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

/**
 * Dispatch an event of the player's command and return the single message posted in its channel
 */
async function postedEvent(packet: CrowniclesPacket): Promise<{
	message: RenderedMessage; embed: RenderedEmbed; interaction: FakeInteraction;
}> {
	const {
		interaction, context
	} = fakeCommand("Hero");
	await dispatch(context, packet);
	const message = singleMessage(interaction);
	expect(message.method).toBe("channel.send");
	return {
		message, embed: embedsOf(message)[0], interaction
	};
}

describe("potion storage", () => {
	it("describes the potion found without an unrelated storage warning", async () => {
		const itemWithDetails = supportItem(ItemCategory.POTION, 21, ItemNature.SPEED, 10);
		const { embed } = await postedEvent(makePacket(ItemFoundPacket, { itemWithDetails }));
		expect(embed.description).toContain("Vitesse");
		expect(embed.description).not.toContain("poche");
	});
});

describe("repayable debt", () => {
	it("tells the credited player in the action channel", async () => {
		const { embed } = await postedEvent(makePacket(PlayerDebtRepayablePacket, { keycloakId: "Hero-keycloak-id" }));
		expect(embed.description).toBe("Vous avez maintenant assez de pièces pour rembourser le notaire.");
	});
});

describe("destination", () => {
	it.each([
		[LANGUAGE.FRENCH, " plage "],
		[LANGUAGE.GERMAN, " Strandes "]
	])("writes the kind of place in %s as in the middle of a sentence", async (lng, expected) => {
		const {
			interaction, context
		} = fakeCommand("Hero");
		interaction.userLanguage = lng;
		await dispatch(context, makePacket(CommandReportChooseDestinationRes, {
			mapId: 1,
			mapTypeId: "be",
			tripDuration: 45,
			isGoingBack: false
		}));
		expect(embedsOf(singleMessage(interaction))[0].description).toContain(expected);
	});

	it.each([
		[45, false, "**45 min"],
		[150, false, "**3 heures**"],
		[30, true, "rebroussez chemin"]
	])("announces a trip of %i minutes (going back: %s)", async (tripDuration, isGoingBack, expected) => {
		const { embed } = await postedEvent(makePacket(CommandReportChooseDestinationRes, {
			mapId: 1,
			mapTypeId: "be",
			tripDuration,
			isGoingBack
		}));

		expect(embed.description).toContain(expected);
		expect(embed.description).toContain("Plage Sentinelle");
	});

	it("tells that a lost player goes on a road drawn at random", async () => {
		const { embed } = await postedEvent(makePacket(CommandReportChooseDestinationRes, {
			mapId: 1,
			mapTypeId: "be",
			tripDuration: 150,
			randomDestinationAffectionId: "lost"
		}));

		expect(embed.description).toContain("partez au hasard");
		expect(embed.description).not.toContain("Vous avez décidé");
		expect(embed.description).toContain("Plage Sentinelle");
	});

	it("adds the score earned in the city the player leaves, in the follow-up of his click", async () => {
		const command = fakeCommand("Hero");
		const {
			click, context
		} = answeredClick(command);

		await dispatch(context, makePacket(CommandReportChooseDestinationRes, {
			mapId: 1,
			mapTypeId: "be",
			tripDuration: 90,
			cityStayScore: 12
		}));

		const message = singleMessage(click);
		expect(message.method).toBe("followUp");
		expect(embedsOf(message)[0].description?.split("\n\n")[1]).toContain("**12** points");
		expect(command.interaction.messages).toEqual([]);
	});
});

function completedMission(missionType: MissionType, rewards: Partial<CompletedMission> = {}): CompletedMission {
	return {
		missionId: "anyFight",
		missionObjective: 3,
		missionVariant: 0,
		numberDone: 3,
		missionType,
		pointsToWin: 0,
		xpToWin: 0,
		gemsToWin: 0,
		moneyToWin: 0,
		...rewards
	};
}

describe("missions", () => {
	it.each([1, 2])("lists the credited money bonus once for %i completed mission(s)", async count => {
		const { embed } = await postedEvent(makePacket(MissionsCompletedPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: Array.from({ length: count }, () => completedMission(MissionType.NORMAL, { moneyToWin: 5 })),
			moneyBlessingBonus: 1
		}));
		const text = embed.fields?.map(field => field.value).join("\n");
		expect(text?.match(/Bourse dorée/gu)).toHaveLength(1);
		expect(text).toContain(`**1 ${CrowniclesIcons.unitValues.money}** de plus.`);
	});

	it("lists a single completed mission without total", async () => {
		const { embed } = await postedEvent(makePacket(MissionsCompletedPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: [completedMission(MissionType.DAILY, { gemsToWin: 2 })]
		}));

		expect(embed.title).toContain("Hero");
		expect(embed.fields).toHaveLength(1);
		expect(embed.fields?.[0].value).toContain("Faire 3 combats");
	});

	it("groups the completed missions by kind and sums their rewards", async () => {
		const { embed } = await postedEvent(makePacket(MissionsCompletedPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: [
				completedMission(MissionType.CAMPAIGN, { moneyToWin: 100 }),
				completedMission(MissionType.NORMAL, { moneyToWin: 50 }),
				completedMission(MissionType.NORMAL, { xpToWin: 30 })
			],
			nextCampaignMission: completedMission(MissionType.CAMPAIGN)
		}));

		expect(embed.fields).toHaveLength(4);
		expect(embed.fields?.[1].value.split("\n")).toHaveLength(2);
		const total = embed.fields?.[2].value.split("\n") ?? [];
		expect(total).toHaveLength(2);
		expect(total[0]).toContain("150");
		expect(total[1]).toContain("30");
	});

	it("adds the tokens of the completed missions to the total", async () => {
		const { embed } = await postedEvent(makePacket(MissionsCompletedPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: [
				completedMission(MissionType.CAMPAIGN, { tokensToWin: 4 }),
				completedMission(MissionType.NORMAL, { moneyToWin: 50 })
			]
		}));

		expect(embed.fields?.[0].value).toContain("+4");
		expect(embed.fields?.at(-1)?.value.split("\n").some(line => line.includes("Jetons") && line.includes("4"))).toBe(true);
	});

	it("tells when several completed missions brought no reward", async () => {
		const { embed } = await postedEvent(makePacket(MissionsCompletedPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: [completedMission(MissionType.NORMAL), completedMission(MissionType.NORMAL)]
		}));

		expect(embed.fields?.at(-1)?.value.split("\n")).toHaveLength(1);
	});

	it("skips the notification of a player deleted from keycloak", async () => {
		const {
			interaction, context
		} = fakeCommand("Hero");
		await dispatch(context, makePacket(MissionsCompletedPacket, {
			keycloakId: "deleted-keycloak-id",
			missions: [completedMission(MissionType.DAILY)]
		}));

		expect(interaction.messages).toEqual([]);
	});

	it("lists the expired missions with their progress", async () => {
		const { embed } = await postedEvent(makePacket(MissionsExpiredPacket, {
			keycloakId: "Hero-keycloak-id",
			missions: [
				{
					...completedMission(MissionType.NORMAL), numberDone: 1
				}
			]
		}));

		expect(embed.description).toContain("(1/3)");
	});
});

describe("alteration events", () => {
	it("tells the cure of an affection with its remedy", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: "Hero-keycloak-id",
			alterationId: "hurt",
			cause: ALTERATION_END_CAUSES.BED
		}));

		expect(embed.description).toContain("Vos blessures se sont refermées");
		expect(embed.description).toContain("vrai lit");
	});

	it("tells the end of the sleep with the health recovered, its share lost to the affection and what remains", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: "Hero-keycloak-id",
			alterationId: "sleeping",
			cause: ALTERATION_END_CAUSES.NATURAL,
			healthRecovered: 5,
			healthAffectionShare: {
				affectionId: "sick", nominal: 10, affected: 5
			},
			remainingAffectionId: "sick"
		}));

		expect(embed.description).toContain("Vous ouvrez les yeux");
		expect(embed.description).not.toContain("Les soins sont moins efficaces.");
		expect(embed.description).not.toContain("en est venu");
		expect(embed.description).not.toContain("Vie récupérée");
		expect(embed.description).toContain("Vie gagnée : **5** au lieu de **10**, car vous êtes");
		expect(embed.description?.match(/Malade/gu)).toHaveLength(1);
	});

	it("tells a forced wake as such, with the health of the time slept and the tiredness it left", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: "Hero-keycloak-id",
			alterationId: "sleeping",
			cause: ALTERATION_END_CAUSES.FORCED_WAKE,
			healthRecovered: 3,
			remainingAffectionId: "tired"
		}));

		expect(embed.description).toContain("avant la fin de votre sommeil");
		expect(embed.description).not.toContain("reposé");
		expect(embed.description).toContain("Vie récupérée : **3**");
		expect(embed.description).toContain("**Fatigué**");
	});

	it("tells the part of a fusion a partial cure left", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: "Hero-keycloak-id",
			alterationId: "feverish",
			cause: ALTERATION_END_CAUSES.MEAL,
			remainingAffectionId: "sick"
		}));

		expect(embed.description).toContain("Votre fièvre est tombée");
		expect(embed.description).toContain("Un bon repas");
		expect(embed.description).toContain("**Malade**");
	});

	it.each([
		[{
			affectionId: "hurt", nominal: -10, affected: -15
		}, ["Vie perdue : **10 + 5**", "**Blessé** augmente les dégâts subis."]],
		[{
			affectionId: "sick", nominal: 40, affected: 20
		}, ["Vie gagnée : **20**", "au lieu de **40**", "**Malade**"]]
	])("tells the share of the affection in a health change (%o)", async (share, expected) => {
		const { embed } = await postedEvent(makePacket(PlayerHealthAffectedPacket, {
			keycloakId: "Hero-keycloak-id",
			share
		}));

		for (const text of expected) {
			expect(embed.description).toContain(text);
		}
	});

	it("keeps recipes behind a private button when an affection falls", async () => {
		const { embed, interaction, message } = await postedEvent(makePacket(PlayerAffectionFallenPacket, {
			keycloakId: "Hero-keycloak-id",
			sheet: {
				affectionId: "sick",
				endTime: Date.now() + 90 * 60_000,
				effects: ["healingMultiplier"],
				remedies: [
					{
						remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN
					},
					{
						remedy: COOKED_REMEDIES.HERBAL_TEA, source: REMEDY_SOURCES.RECIPE_UNKNOWN
					}
				]
			}
		}));

		expect(embed.title).toContain("Hero | 🤢 Malade");
		expect(embed.description).not.toContain("Malade");
		expect(embed.description).toMatch(/^[^\n]*\*\*Fin naturelle\*\* : <t:\d+:R>$/u);
		expect(JSON.stringify(message.payload)).toContain("Voir les remèdes");
		const click = fakeClick(interaction.user, "heal");
		await clickOn(interaction.collectors[0], click);
		expect(JSON.stringify(click.messages[0].payload)).toContain("Les soins sont moins efficaces.");
		expect(JSON.stringify(click.messages[0].payload)).toContain("**Tisane médicinale** : recette encore inconnue");
		expect(click.messages[0].payload).toMatchObject({ flags: MessageFlags.Ephemeral });
	});

	it("announces normal healing again only when the illness has really ended", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: "Hero-keycloak-id",
			alterationId: "sick",
			cause: ALTERATION_END_CAUSES.NATURAL
		}));
		expect(embed.description).toContain("Vos soins retrouvent leur efficacité.");
	});

	it("tells the health lost to the affection over time", async () => {
		const { embed } = await postedEvent(makePacket(PlayerAffectionHealthLostPacket, {
			keycloakId: "Hero-keycloak-id",
			affectionId: "starving",
			healthLost: 3
		}));

		expect(embed.description).toContain("**Affamé**");
		expect(embed.description).toContain("Vie perdue : **3**");
	});
});

describe("player events", () => {
	it("announces the knock-out in the channel and in private", async () => {
		const {
			interaction, context
		} = fakeCommand("Hero");
		const privateMessages: unknown[] = [];
		Object.assign(interaction.user, {
			send: (payload: unknown): Promise<void> => {
				privateMessages.push(payload);
				return Promise.resolve();
			}
		});

		await dispatch(context, makePacket(PlayerDeathPacket, { fullRecoveryAt: 1_800_000_000_000 }));

		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.description).toContain("30%");
		expect(embed.description).toContain("<t:1800000000:R>");
		expect(privateMessages).toHaveLength(1);
		expect(JSON.stringify(privateMessages)).toContain("<t:1800000000:R>");
		const collector = interaction.collectors[0];
		await clickOn(collector, fakeClick(fakeUser("Other"), "respawnPreview"));
		expect(sentPackets(CommandRespawnPacketReq)).toHaveLength(0);
		const click = fakeClick(interaction.user, "respawnPreview");
		const defer = vi.spyOn(click, "deferReply");
		await clickOn(collector, click);
		expect(defer).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
		expect(sentPackets(CommandRespawnPacketReq)).toMatchObject([{
			context: { discord: { interaction: click.id } }, packet: { previewOnly: true }
		}]);
	});

	it.each([
		[0, false],
		[40, true]
	])("tells what leaving the island cost (%i guild points)", async (guildPointsLost, malusShown) => {
		const { embed } = await postedEvent(makePacket(PlayerLeavePveIslandPacket, {
			moneyLost: 120, guildPointsLost
		}));

		expect(embed.description).toContain("120");
		expect(embed.description?.includes("Points de guilde perdus : **40**")).toBe(malusShown);
	});

	it("lists the rewards of a level up", async () => {
		const { embed } = await postedEvent(makePacket(PlayerLevelUpPacket, {
			keycloakId: "Hero-keycloak-id",
			level: 10,
			fightUnlocked: true,
			guildUnlocked: false,
			healthRestored: true,
			classesTier1Unlocked: false,
			classesTier2Unlocked: true,
			classesTier3Unlocked: false,
			classesTier4Unlocked: false,
			classesTier5Unlocked: false,
			missionSlotUnlocked: false,
			pveUnlocked: false,
			statsIncreased: false
		}));

		const [level, ...rewards] = embed.description?.split("\n").filter(line => line !== "") ?? [];
		expect(level).toContain("niveau **10**");
		expect(rewards).toHaveLength(3);
		expect(rewards[0]).toContain("Combats débloqués avec les commandes </fight:0>");
		expect(rewards[1]).toContain("Votre vie a été restaurée.");
		expect(rewards[2]).toContain("Classes de palier 2 débloquées");
	});

	it.each([
		[{
			giveInGuild: true, giveInPlayerInv: false, noRoomInGuild: false
		}, undefined],
		[{
			giveInGuild: false, giveInPlayerInv: true, noRoomInGuild: false
		}, undefined],
		[{
			giveInGuild: false, giveInPlayerInv: false, noRoomInGuild: true
		}, ERROR_COLOR]
	])("tells where the received pet goes (%o)", async (destination, color) => {
		const { embed } = await postedEvent(makePacket(PlayerReceivePetPacket, {
			...destination, petTypeId: 1, petSex: "m"
		}));

		expect(embed.color).toBe(color);
	});

	it.each([
		["m", "**il est irisé**"],
		["f", "**elle est irisée**"]
	] as const)("tells that the received pet (%s) wears the colors of the aurora", async (petSex, expected) => {
		const { embed } = await postedEvent(makePacket(PlayerReceivePetPacket, {
			giveInGuild: false, giveInPlayerInv: true, noRoomInGuild: false, petTypeId: 1, petSex, iridescent: true
		}));

		const [, mention] = embed.description?.split("\n\n") ?? [];
		expect(mention).toContain(expected);
		expect(mention).toContain(CrowniclesIcons.other.iridescentPet);
	});

	it.each([
		[false, false],
		[true, true]
	])("says nothing of the colors of a pet which has none or is not kept (iridescent %s, no room %s)", async (iridescent, noRoomInGuild) => {
		const { embed } = await postedEvent(makePacket(PlayerReceivePetPacket, {
			giveInGuild: false, giveInPlayerInv: !noRoomInGuild, noRoomInGuild, petTypeId: 1, petSex: "m", iridescent
		}));

		expect(embed.description).not.toContain("irisé");
		expect(embed.description).not.toContain("\n\n");
	});

	it("tells that a different text describes each destination of a received pet", async () => {
		const descriptions = new Set<string | undefined>();
		for (const destination of [
			{
				giveInGuild: true, giveInPlayerInv: false
			},
			{
				giveInGuild: false, giveInPlayerInv: true
			},
			{
				giveInGuild: false, giveInPlayerInv: false
			}
		]) {
			const { embed } = await postedEvent(makePacket(PlayerReceivePetPacket, {
				...destination, noRoomInGuild: false, petTypeId: 1, petSex: "m"
			}));
			descriptions.add(embed.description);
		}

		expect(descriptions.size).toBe(3);
	});
});

describe("guild events", () => {
	it("announces the new level of the guild", async () => {
		const { embed } = await postedEvent(makePacket(GuildLevelUpPacket, {
			guildName: "TheGuild", level: 7
		}));

		expect(embed.title).toContain("TheGuild");
		expect(embed.description).toContain("**7**");
	});

	it("tells which food the guild received", async () => {
		const { embed } = await postedEvent(makePacket(GiveFoodToGuildPacket, {
			quantity: 3, selectedFoodIndex: PetConstants.PET_FOOD_BY_ID.indexOf(PetConstants.PET_FOOD.HERBIVOROUS_FOOD)
		}));

		expect(embed.description).toContain("3");
	});

	it("tells that the guild storage is full", async () => {
		const { embed } = await postedEvent(makePacket(NoFoodSpaceInGuildPacket, {
			food: PetFood.CANDY, quantity: 4
		}));

		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.description).toContain("4");
	});
});

describe("king's challenge", () => {
	const reward = {
		money: 300, tokens: 2, gems: 1
	};

	it("gives the points to the next tier and reminds a player full of tokens to use them", async () => {
		const { embed } = await postedEvent(makePacket(KingChallengeTierReachedPacket, {
			keycloakId: "Hero-keycloak-id",
			tier: 2,
			crossedTiers: 1,
			reward,
			pointsToNextTier: 450,
			ownedTokens: TokensConstants.MAX
		}));

		const lines = embed.description?.split("\n") ?? [];
		expect(lines).toHaveLength(3);
		expect(lines[0]).toContain("300");
		expect(lines[1]).toContain("450");
	});

	it("congratulates the player who completed the challenge", async () => {
		const { embed } = await postedEvent(makePacket(KingChallengeTierReachedPacket, {
			keycloakId: "Hero-keycloak-id",
			tier: 5,
			crossedTiers: 2,
			reward,
			ownedTokens: 0
		}));

		expect(embed.description?.split("\n")).toHaveLength(2);
	});
});

describe("royal letters", () => {
	it("lists the gifts of the letter and the place of the player in the Contest", async () => {
		const { embed } = await postedEvent(makePacket(RoyalLetterPacket, {
			keycloakId: "Hero-keycloak-id",
			letter: 4,
			letters: 7,
			tokens: 20,
			money: 2000,
			gems: 0,
			ranking: {
				rank: 12,
				rankedPlayers: 340
			}
		}));

		const paragraphs = embed.description?.split("\n\n") ?? [];
		expect(paragraphs).toHaveLength(4);
		expect(paragraphs[0]).toContain("4 sur 7");
		expect(paragraphs[1]).toContain(`niveau ${FightConstants.REQUIRED_LEVEL}`);
		expect(paragraphs[2].split("\n")).toHaveLength(3);
		expect(paragraphs[3]).toContain("12 sur 340");
	});

	it("leaves out the gifts the letter does not bring and the place of an unranked player", async () => {
		const { embed } = await postedEvent(makePacket(RoyalLetterPacket, {
			keycloakId: "Hero-keycloak-id",
			letter: 7,
			letters: 7,
			tokens: 0,
			money: 2000,
			gems: 5
		}));

		const paragraphs = embed.description?.split("\n\n") ?? [];
		expect(paragraphs).toHaveLength(3);
		expect(paragraphs[2].split("\n")).toHaveLength(3);
		expect(paragraphs[2]).not.toContain("jeton");
	});
});

describe("quests", () => {
	const steps = QuestConstants.STEPS[QUEST_IDS.SEEDS].length;

	function seedsQuestUpdate(stepsDone: number): QuestUpdateKind {
		if (stepsDone === steps) {
			return QUEST_UPDATE_KINDS.COMPLETED;
		}
		return stepsDone === 1 ? QUEST_UPDATE_KINDS.OBTAINED : QUEST_UPDATE_KINDS.PROGRESSED;
	}

	it.each([
		[1, 3],
		[2, 2],
		[steps, 2]
	])("describes the quest after %i steps", async (stepsDone, descriptionParts) => {
		const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
			keycloakId: "Hero-keycloak-id",
			quest: {
				questId: QUEST_IDS.SEEDS, stepsDone
			},
			update: seedsQuestUpdate(stepsDone)
		}));

		expect(embed.title).toContain("Hero");
		expect(embed.fields).toHaveLength(3);
		expect(embed.description?.split("\n").filter(line => line !== "").length).toBeGreaterThanOrEqual(descriptionParts);
	});

	it("ends the sealed letter quest with what the letter says, and only tells how to get it before", async () => {
		async function describeSealedLetter(stepsDone: number, update: QuestUpdateKind): Promise<string> {
			const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
				keycloakId: "Hero-keycloak-id",
				quest: {
					questId: QUEST_IDS.SEALED_LETTER, stepsDone
				},
				update
			}));
			return `${embed.description} ${embed.fields?.map(field => field.value).join(" ")}`;
		}

		const obtained = await describeSealedLetter(1, QUEST_UPDATE_KINDS.OBTAINED);
		expect(obtained).toContain(`palier ${QuestConstants.SEALED_LETTER.KING_CHALLENGE_TIER}`);
		expect(obtained).not.toContain("trône");
		expect(await describeSealedLetter(2, QUEST_UPDATE_KINDS.COMPLETED)).toContain("quittera le trône");
	});

	it("titles differently the obtained, progressed and completed quests", async () => {
		const titles = new Set<string | undefined>();
		for (const stepsDone of [1, 2, steps]) {
			const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
				keycloakId: "Hero-keycloak-id",
				quest: {
					questId: QUEST_IDS.SEEDS, stepsDone
				},
				update: seedsQuestUpdate(stepsDone)
			}));
			titles.add(embed.title);
		}

		expect(titles.size).toBe(3);
	});

	describe("cooking recipes", () => {
		function recipesQuest(found: (total: number) => number): CollectionQuestProgress {
			return {
				questId: QUEST_IDS.COOKING_RECIPES,
				found: found(5) * COOKING_RECIPES_QUEST_SOURCES.length,
				total: 5 * COOKING_RECIPES_QUEST_SOURCES.length,
				categories: COOKING_RECIPES_QUEST_SOURCES.map(categoryId => ({
					categoryId,
					found: found(5),
					total: 5,
					...categoryId === RecipeDiscoverySource.GASPARD_JO && found(5) < 5 ? { nextRequirement: 1500 } : {}
				}))
			};
		}

		it("tells where to look for every source when the quest is obtained", async () => {
			const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
				keycloakId: "Hero-keycloak-id",
				quest: recipesQuest(() => 0),
				update: QUEST_UPDATE_KINDS.OBTAINED
			}));

			expect(embed.title).toContain("nouvelle quête");
			expect(embed.description).toContain("Les recettes du royaume");
			expect(embed.description).toContain("0 recette découverte sur 35");
			expect(embed.description).toContain("Croiser Gaspard-Jo");
			expect(embed.description).toContain(`**${new Intl.NumberFormat("fr").format(1500)}**`);
			expect(embed.description).not.toMatch(/\{\{|undefined/);
			expect(embed.fields?.map(field => field.name)).toEqual(["🧭 Journal de quêtes"]);
		});

		it("announces the sources completed by the recipes just learned", async () => {
			const quest = recipesQuest(() => 2);
			quest.categories[0].found = 5;
			const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
				keycloakId: "Hero-keycloak-id",
				quest,
				update: QUEST_UPDATE_KINDS.PROGRESSED,
				completedCategories: [RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE]
			}));

			expect(embed.title).toContain("progresse");
			expect(embed.fields?.[0].name).toContain("Source complétée");
			expect(embed.fields?.[0].value).toContain("**Niveau** : vous en connaissez toutes les recettes.");
			expect(embed.fields).toHaveLength(2);
		});

		it("congratulates the player who learned every recipe", async () => {
			const { embed } = await postedEvent(makePacket(QuestUpdatedPacket, {
				keycloakId: "Hero-keycloak-id",
				quest: recipesQuest(total => total),
				update: QUEST_UPDATE_KINDS.COMPLETED,
				completedCategories: [RecipeDiscoverySource.ISLAND_BOSS]
			}));

			expect(embed.title).toContain("accompli une quête");
			expect(embed.description).not.toContain("Croiser");
			expect(embed.fields?.map(field => field.name)).toEqual([
				"✅ Source complétée",
				"🏆 Quête accomplie",
				"🧭 Journal de quêtes"
			]);
			expect(embed.fields?.[1].value).toContain("toutes les recettes que le royaume a à offrir");
		});
	});
});
