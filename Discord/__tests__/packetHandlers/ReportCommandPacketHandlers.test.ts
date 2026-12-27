import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/commands/player/ReportCommandPacketHandlers";
import * as ReportPackets from "../../../Lib/src/packets/commands/CommandReportPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { ItemEnchantment } from "../../../Lib/src/types/ItemEnchantment";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	answeredClick, dispatch, fakeCommand, RenderedMessage, renderedText, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

const PVE_ATTACK = {
	enchantmentId: ItemEnchantment.PVE_ATTACK_1.id,
	enchantmentType: ItemEnchantment.PVE_ATTACK_1.kind.type.id
};

const APARTMENT = {
	cityId: "boug_coton",
	mapLocationId: 6
};

type ReportPacketName = keyof typeof ReportPackets;

/**
 * A big event result without any gain or loss but the ones a test adds
 */
const BIG_EVENT_RESULT = {
	eventId: 4,
	possibilityId: "wish",
	outcomeId: "8",
	score: 0,
	money: 0,
	health: 0,
	energy: 0,
	gems: 0,
	tokens: 0,
	experience: 0,
	oneshot: false
};

/**
 * Answers of Core to the city and travel menus of the report, each with the texts the player must read
 */
const ANSWERS: [ReportPacketName, object, string[]][] = [
	["CommandReportDoctorRes", {
		health: 130, moneySpent: 700, curedAffectionId: "hurt"
	}, ["Médecin", `**130** ${CrowniclesIcons.unitValues.health}`, "**700**", "Affection guérie : **Blessé**"]],
	["CommandReportEatInnMealRes", {
		energy: 40, moneySpent: 120
	}, ["Hero, vous mangez à l'auberge !", "**40**", "**120**"]],
	["CommandReportSleepRoomRes", {
		roomId: "simpleRoom", health: 30, moneySpent: 200
	}, ["chambre simple", "**30**", "**200**"]],
	["CommandReportNotEnoughMoneyRes", { missingMoney: 77 }, ["Il vous manque 77"]],
	["CommandReportEnchantNotEnoughCurrenciesRes", {
		missingMoney: 50, missingGems: 0
	}, ["pas assez d'argent pour payer", "**50**"]],
	["CommandReportEnchantNotEnoughCurrenciesRes", {
		missingMoney: 0, missingGems: 5
	}, ["pas assez de gemmes pour payer", "**5**"]],
	["CommandReportEnchantNotEnoughCurrenciesRes", {
		missingMoney: 50, missingGems: 5
	}, ["pas assez d'argent et de gemmes", "**50**", "**5**"]],
	["CommandReportItemEnchantedRes", PVE_ATTACK, ["enchantement réussi", "**Attaque PvE I**"]],
	["CommandReportEnchanterDisenchantRes", PVE_ATTACK, ["désenchantement réussi", "**Attaque PvE I**"]],
	["CommandReportBuyHomeRes", { cost: 5000 }, ["achat de maison réussi", "**5000"]],
	["CommandReportUpgradeHomeRes", { cost: 8000 }, ["amélioration de maison réussie", "**8000"]],
	["CommandReportMoveHomeRes", { cost: 3000 }, ["déménagement réussi", "**3000"]],
	["CommandReportMoveHomeRes", {
		cost: 3000, rentDeducted: 200
	}, ["**3000", "dont **200"]],
	["CommandReportApartmentBuyRes", {
		...APARTMENT, cost: 4000
	}, ["dans **Boug-Coton** contre **4000"]],
	["CommandReportApartmentClaimRentRes", {
		...APARTMENT, rentClaimed: 300
	}, ["**300", "**Boug-Coton**"]],
	["CommandReportApartmentClaimRentTooLowRes", {
		...APARTMENT, currentRent: 10, minRequired: 50
	}, ["**10", "au moins **50"]],
	["CommandReportNotaryDebtRepaidRes", {
		repaid: 600, debt: 0
	}, ["dette remboursée", "**600**", "de nouveau à vous"]],
	["CommandReportNotaryDebtRepaidRes", {
		repaid: 300, debt: 700
	}, ["en partie remboursée", "**300**", "**700**"]],
	["CommandReportNotaryDebtRepaidRes", {
		repaid: 0, debt: 700
	}, ["n'encaisse rien", "**700**"]],
	["CommandReportApartmentAlreadyOwnedRes", APARTMENT, ["déjà un logis dans **Boug-Coton**"]],
	["CommandReportApartmentRequiresHomeRes", APARTMENT, ["demeure officielle", "**Boug-Coton**"]],
	["CommandReportUseTokensRefusePacketRes", {}, ["conserver vos jetons"]],
	["CommandReportReinforceSailRefusePacketRes", {}, ["Hero, à petite allure", "Morgat hausse les épaules"]],
	["CommandReportReinforceSailUnavailablePacketRes", {}, ["trop tard", "restent dans votre sac"]],
	["CommandReportWakeUpRes", {
		affection: {
			id: "tired", endTime: Date.now() + 4 * 60 * 60_000
		}
	}, ["Hero, vous vous levez", "les paupières lourdes", "**Fatigué** · Fin <t:"]],
	["CommandReportWakeUpRefusedRes", {}, ["Vous ne dormez plus"]],
	["CommandReportSetOffRes", {
		healthLost: 30,
		affection: {
			id: "slow", endTime: Date.now() + 40 * 60_000
		}
	}, ["Hero, vous repartez", "Vie perdue : **30**", "**Lent** · Fin <t:"]],
	["CommandReportSetOffRefusedRes", {
		reason: "notEnoughHealth",
		cost: {
			healthCost: 45, canSetOff: false
		}
	}, ["plus de **45**"]],
	["CommandReportSetOffRefusedRes", { reason: "notSoreFeet" }, ["ne vous font plus souffrir"]],
	["CommandReportTokenMerchantBoughtRes", { amount: 4 }, ["**4 jetons**"]],
	["CommandReportTokenMerchantTooMuchRes", {}, ["ne peut plus rien vous céder"]],
	["CommandReportTokenMerchantFullRes", {}, ["poches débordent"]],
	["CommandReportTokenMerchantRefuseRes", {}, ["déclinez l'offre"]],
	["CommandReportTokenMerchantCannotAffordRes", {}, ["pas assez d'or"]],
	["CommandReportTokenMerchantCharityRes", { amount: 2 }, ["**2 jetons**", "sans rien demander"]],
	["CommandReportTokenMerchantCharityAlreadyUsedRes", {}, ["déjà fait l'aumône"]],
	["CommandReportUpgradeItemRes", {
		itemCategory: 0, newItemLevel: 3
	}, ["**niveau 3**"]],
	["CommandReportUpgradeItemMissingMaterialsRes", {}, ["matériaux insuffisants"]],
	["CommandReportUpgradeItemMaxLevelRes", {}, ["niveau maximum atteint"]],
	["CommandReportEquipmentChangedRes", {}, ["n'est plus le même"]],
	["CommandReportBlacksmithUpgradeRes", {
		itemCategory: 0, newItemLevel: 4, totalCost: 900, boughtMaterials: false
	}, ["frappe l'enclume", "niveau 4"]],
	["CommandReportBlacksmithUpgradeRes", {
		itemCategory: 0, newItemLevel: 4, totalCost: 900, boughtMaterials: true
	}, ["fournit les matériaux manquants", "niveau 4"]],
	["CommandReportBlacksmithNotEnoughMoneyRes", { missingMoney: 123 }, ["**123**"]],
	["CommandReportBlacksmithMissingMaterialsRes", {}, ["achetez-les directement au forgeron"]],
	["CommandReportBlacksmithEnchantmentTransferRes", {
		...PVE_ATTACK, cost: 400
	}, ["transfert d'enchantement", "**Attaque PvE I**"]],
	["CommandReportScrapDealerRecycleRes", {
		materialLoot: [
			{
				materialId: 1, quantity: 3
			}
		],
		moneyGained: 40
	}, ["**40**", "Chlorate de potassium x**3**"]],
	["CommandReportRoyalBlacksmithUpgradeRes", {
		itemCategory: 0, upgradeCost: 1000, materialsCost: 0, gemCost: 5, boughtMaterials: false
	}, ["marteau serti de runes", "**5** "]],
	["CommandReportRoyalBlacksmithUpgradeRes", {
		itemCategory: 0, upgradeCost: 1000, materialsCost: 300, gemCost: 5, boughtMaterials: true
	}, ["combler vos matériaux manquants", "**300**"]],
	["CommandReportRoyalBlacksmithVeilSettingRes", { price: 30000 }, ["la rapporter à Brann"]],
	["CommandReportRoyalBlacksmithNotEnoughMoneyRes", { missingMoney: 10 }, ["**10**"]],
	["CommandReportRoyalBlacksmithNotEnoughGemsRes", { missingGems: 3 }, ["**3**"]],
	["CommandReportRoyalBlacksmithMissingMaterialsRes", {}, ["matériaux précis"]],
	["CommandReportRoyalBlacksmithMockBadgeGivenRes", {}, ["Vous gagnez le badge"]],
	["CommandReportRoyalBlacksmithMockBadgeAlreadyOwnedRes", {}, ["lève les yeux au ciel"]],
	["CommandReportHomeBedRes", { health: 25 }, ["**25**"]],
	["CommandReportCatchUpSleepRes", {
		sleepMinutes: 120, moneySpent: 300
	}, ["Hero, vous rattrapez votre sommeil", "vous dormirez", "**300**"]],
	["CommandReportCatchUpSleepRes", { sleepMinutes: 45 }, ["vous dormirez"]],
	["CommandReportBedCooldownRes", { nextAvailableAt: 1_800_000_000_000 }, ["<t:1800000000:R>"]],
	["CommandReportEatInnMealCooldownRes", { nextAvailableAt: 1_800_000_000_000 }, ["<t:1800000000:R>"]],
	["CommandReportCityOfferChangedRes", {}, ["Cette offre n'est plus valable", "Rien n'a été dépensé"]],
	["CommandReportCityInventoryFullRes", {}, ["Inventaire plein"]],
	["CommandReportGuildDomainPurchaseRes", { cost: 0 }, ["domaine installé", "actes officiels"]],
	["CommandReportGuildDomainRelocateRes", { cost: 2000 }, ["domaine déplacé", "**2000"]],
	["CommandReportGuildDomainNotEnoughTreasuryRes", { missingTreasury: 700 }, ["**700"]],
	["CommandReportGardenCompostRes", {
		plantId: 1, quantity: 5, materials: [1, 2]
	}, ["**5** 🌿 Herbe commune", "Chlorate de potassium", "Planche d'acacia"]],
	["CommandReportGardenCompostNotEnoughPlantsRes", {
		plantId: 1, quantity: 5
	}, ["Herbe commune", "composter **5**"]],
	["CommandReportRefusePveFightRes", {}, ["Journal de Hero", "ne pas engager le combat"]],
	["CommandReportStayInCity", {}, ["vous êtes en ville", "</report:0>"]],
	["CommandReportBigEventResultRes", {
		...BIG_EVENT_RESULT, petLove: 3, karma: 2, karmaTier: "beloved"
	}, ["Lien avec votre familier : **renforcé", "Karma : **amélioré, et votre réputation est excellente"]],
	["CommandReportBigEventResultRes", {
		...BIG_EVENT_RESULT, petLove: -4, karma: -10, karmaTier: "unknown"
	}, ["Lien avec votre familier : **fragilisé", "Karma : **dégradé, et votre réputation n'est ni bonne ni mauvaise"]],
	["CommandReportBigEventResultRes", {
		...BIG_EVENT_RESULT, randomChoiceAffectionId: "drunk"
	}, ["L'alcool vous monte à la tête", "Journal de Hero"]],
	["CommandReportBigEventFightResultRes", {
		eventId: 10, possibilityId: "help", outcomeId: "14", monsterId: "giantFish", won: false, fledAffectionId: "scared", experience: 0, health: -15, money: 0
	}, ["**Effrayé** : la peur l'emporte, et vous prenez la fuite sans combattre.", "Journal de Hero", "15"]],
	["CommandReportBigEventFightResultRes", {
		eventId: 11, possibilityId: "followHint", outcomeId: "8", monsterId: "bandit", won: false, money: 0, health: -20, experience: 0, lostScore: 180
	}, ["Points perdus avec le K.O. : **180"]]
];

/**
 * Dispatch the answer of Core to a click of the player in his report and return the single message displayed, on the
 * click or on the command
 */
async function renderAnswer(name: ReportPacketName, payload: object): Promise<RenderedMessage> {
	const command = fakeCommand("Hero");
	const {
		click, context
	} = answeredClick(command);
	const packetClass = ReportPackets[name] as new () => CrowniclesPacket;
	await dispatch(context, makePacket(packetClass, payload));
	return singleMessage({ messages: [...command.interaction.messages, ...click.messages] });
}

describe("report answers", () => {
	it("itemizes the blessing alongside an affection without repeating either total", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT, money: 17, moneyBlessingBonus: 2, health: -26, extraDamage: { affectionId: "hurt", amount: 9 }
		}));
		expect(text).toContain("Argent gagné : **15");
		expect(text).toContain(`**Bourse dorée** : vous gagnez **2 ${CrowniclesIcons.unitValues.money}** de plus.`);
		expect(text).toContain("Vie perdue : **17 + 9**");
		expect(text).toContain("**Blessé**");
		expect(text).not.toContain("Argent gagné : **17");
	});

	it("adds only the actual extra damage to the hit in a big event and a fight result", async () => {
		const loss = { health: -20, extraDamage: { affectionId: "hurt", amount: 3 } };
		const event = await renderAnswer("CommandReportBigEventResultRes", { ...BIG_EVENT_RESULT, ...loss });
		const fight = await renderAnswer("CommandReportBigEventFightResultRes", {
			eventId: 11, possibilityId: "followHint", outcomeId: "8", monsterId: "bandit", won: false, money: 0, experience: 0, ...loss
		});
		for (const message of [event, fight]) {
			const text = renderedText(message);
			expect(text).toContain("Vie perdue : **17 + 3**");
			expect(text).toContain("**Blessé** augmente les dégâts subis.");
			expect(text).not.toContain("Vie perdue : **20");
		}
	});

	it("attributes the cost of setting off to the old affection, not its replacement", async () => {
		const text = renderedText(await renderAnswer("CommandReportSetOffRes", {
			healthLost: 45, extraDamage: { affectionId: "hurt", amount: 15 },
			affection: { id: "slow", endTime: Date.now() + 40 * 60_000 }
		}));
		expect(text).toContain("Vie perdue : **30 + 15**");
		expect(text).toContain("**Blessé** augmente les dégâts subis.");
		expect(text).toContain("**Lent** · Fin");
	});

	it("keeps the repayment notice alongside the activity in the same journal result", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT, money: 120, debtNowRepayable: true, effect: { name: "sleeping", time: 180 }
		}));
		expect(text).toContain("Endormi");
		expect(text).toContain("Vous avez maintenant assez de pièces pour rembourser le notaire.");
	});

	it("places the fusion and its deadline in the journal and leaves effects behind the remedies button", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT,
			affectionNotice: {
				previousAffectionId: "hurt",
				sheet: {
					affectionId: "infectedWound", endTime: Date.now() + 3600000, effects: ["healingMultiplier"], remedies: []
				}
			}
		}));
		expect(text).toContain("Journal de Hero");
		expect(text).toContain("Blessé →");
		expect(text).toContain("**Plaie infectée** · Fin <t:");
		expect(text).not.toContain("Les soins sont moins efficaces.");
		expect(text).toContain("Voir les remèdes");
	});

	it("only shows the new delay for a prolongation", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT,
			affectionNotice: {
				previousAffectionId: "sick",
				sheet: {
					affectionId: "sick", endTime: Date.now() + 3600000, effects: ["healingMultiplier"], remedies: []
				}
			}
		}));
		expect(text).toContain("Durée prolongée");
		expect(text).toContain("**Malade**");
		expect(text).not.toContain("Les soins sont moins efficaces.");
	});

	it("distinguishes a pause in travel from an affection", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT, effect: { name: "sleeping", time: 180 }
		}));
		expect(text).toContain("Endormi");
		expect(text).toMatch(/Reprise du voyage : <t:\d+:R>/u);
		expect(text).not.toContain("Voir les remèdes");
	});

	it("keeps health recovered and the new affection in the wake-up response", async () => {
		const text = renderedText(await renderAnswer("CommandReportWakeUpRes", {
			affection: { id: "tired", endTime: Date.now() + 3600000 },
			recovery: { healthRecovered: 12 },
			affectionNotice: {
				sheet: {
					affectionId: "tired", endTime: Date.now() + 3600000, effects: [], remedies: []
				}
			}
		}));
		expect(text).toContain("Vie récupérée : **12**");
		expect(text.match(/Fatigué/gu)).toHaveLength(1);
		expect(text).toContain("Voir les remèdes");
	});

	it.each(ANSWERS)("%s %o displays its outcome", async (name, payload, expectedTexts) => {
		const text = renderedText(await renderAnswer(name, payload));

		for (const expected of expectedTexts) {
			expect(text).toContain(expected);
		}
	});

	it("never shows the value of the pet love nor of the karma after a big event", async () => {
		const text = renderedText(await renderAnswer("CommandReportBigEventResultRes", {
			...BIG_EVENT_RESULT, petLove: 3, karma: 7, karmaTier: "wellKnown"
		}));

		expect(text).not.toMatch(/[37]/u);
	});
});
