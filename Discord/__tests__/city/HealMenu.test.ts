import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	ContainerBuilder, Message, MessageComponentInteraction
} from "discord.js";

vi.mock("../../src/utils/DiscordCollectorUtils", async () => ({
	DiscordCollectorUtils: {
		...(await import("../mocks/DiscordCollectorUtilsMock")).collectorAcknowledgementMocks,
		sendReaction: vi.fn()
	}
}));

import { LANGUAGE, Language } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	ReactionCollectorApartmentClaimRentReaction,
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityData,
	ReactionCollectorDoctorReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { ReactionCollectorCreationPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ALTERATION_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";
import {
	REMEDY_SOURCES, RemedySource
} from "../../../Lib/src/constants/AffectionSheetConstants";
import { AffectionSheet } from "../../../Lib/src/types/AffectionSheet";
import { getManageHomeMenu } from "../../src/commands/player/report/cityMenu/NotaryMenu";
import {
	addAffectionSection, getHealMenu
} from "../../src/commands/player/report/cityMenu/HealMenu";
import { ReportCityMenuIds } from "../../src/commands/player/report/ReportCityMenuConstants";
import { CityMenuParams } from "../../src/commands/player/report/ReportCityMenuTypes";
import { DiscordCollectorUtils } from "../../src/utils/DiscordCollectorUtils";

const HOUR_MS = 60 * 60 * 1000;

function sheet(source: RemedySource): AffectionSheet {
	return {
		affectionId: "hurt",
		endTime: Date.now() + HOUR_MS,
		effects: ["fragile"],
		remedies: [
			{
				remedy: ALTERATION_REMEDIES.BED, source
			}
		]
	};
}

function packetOf(data: Partial<ReactionCollectorCityData>, reactions: string[] = []): ReactionCollectorCreationPacket {
	return {
		reactions: reactions.map(type => ({
			type, data: {}
		})),
		data: {
			data: {
				home: {},
				health: { current: 75, max: 75 },
				apartmentNotary: { ownedApartments: [] },
				...data
			} as unknown as ReactionCollectorCityData
		}
	} as unknown as ReactionCollectorCreationPacket;
}

function paramsOf(packet: ReactionCollectorCreationPacket, lng: Language = LANGUAGE.FRENCH): CityMenuParams {
	return {
		context: {
			keycloakId: "keycloak-id",
			discord: { interaction: "interaction-id" }
		} as never,
		interaction: {
			user: { id: "discord-user-id" },
			userLanguage: lng
		} as never,
		packet,
		collectorTime: 1000,
		pseudo: "Player"
	};
}

function rendered(containers: ContainerBuilder[]): string {
	return JSON.stringify(containers.map(container => container.toJSON()));
}

function collectorOf(createCollector: ((nestedMenus: never, message: Message) => unknown) | undefined): {
	nestedMenus: {
		changeMenu: ReturnType<typeof vi.fn>; changeToMainMenu: ReturnType<typeof vi.fn>;
	};
	click: (customId: string) => Promise<void>;
} {
	let handler: ((interaction: MessageComponentInteraction) => Promise<void>) | undefined;
	const collector = {
		on: vi.fn((event: string, onCollect: typeof handler) => {
			handler = event === "collect" ? onCollect : handler;
			return collector;
		})
	};
	const nestedMenus = {
		changeMenu: vi.fn().mockResolvedValue(undefined),
		changeToMainMenu: vi.fn().mockResolvedValue(undefined)
	};
	createCollector?.(nestedMenus as never, { createMessageComponentCollector: () => collector } as unknown as Message);
	return {
		nestedMenus,
		click: async customId => {
			await handler?.({
				customId,
				user: { id: "discord-user-id" },
				deferReply: vi.fn().mockResolvedValue(undefined),
				deferUpdate: vi.fn().mockResolvedValue(undefined)
			} as unknown as MessageComponentInteraction);
		}
	};
}

describe("« Se soigner » in the city", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("separates the diagnosis and remedies from the inn, paid treatment and navigation", async () => {
		const menu = getHealMenu(paramsOf(packetOf({
			affectionSheet: sheet(REMEDY_SOURCES.CITY_INN),
			health: { current: 167, max: 220 },
			doctorPrice: 2650,
			inns: [
				{
					innId: "lordInn", meals: [], rooms: []
				}
			]
		}, [ReactionCollectorDoctorReaction.name])));
		if (!("containers" in menu)) {
			throw new Error("Expected a Components V2 care menu");
		}
		expect(menu.containers).toHaveLength(2);
		const [consultation, actions] = menu.containers.map(container => rendered([container]));
		expect(consultation).toContain("Player, le médecin vous examine");
		expect(consultation).toContain("**Blessé**");
		expect(consultation).toContain("**Fin naturelle**");
		expect(consultation).toContain("Vous subissez plus de dégâts.");
		expect(consultation).toContain("**Lit** : à l'auberge de cette ville");
		expect(consultation).not.toContain("custom_id");
		expect(actions).toContain("Soins en ville");
		expect(actions).toContain("L'Auberge du Seigneur");
		expect(actions).toContain('"label":"Entrer"');
		expect(actions).toContain(`${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		expect(actions).toContain(`167 → 220** ${CrowniclesIcons.unitValues.health}`);
		expect(actions).toMatch(/Prix : .*2\s?650/u);
		expect(actions).toContain(ReportCityMenuIds.DOCTOR_CONFIRM);
		expect(actions).toContain(ReportCityMenuIds.BACK_TO_CITY);
		expect(actions).toContain(ReportCityMenuIds.STAY_IN_CITY);
		expect(actions).not.toContain("**Fin naturelle**");

		const { nestedMenus, click } = collectorOf(menu.createCollector);
		await click(`${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		expect(nestedMenus.changeMenu).toHaveBeenCalledWith(`${ReportCityMenuIds.INN_PREFIX}lordInn`);
		await click(ReportCityMenuIds.BACK_TO_CITY);
		expect(nestedMenus.changeToMainMenu).toHaveBeenCalledOnce();
	});

	it.each(LANGUAGE.LANGUAGES)("shows the full price in the doctor's text even if the mobile button is clipped (%s)", lng => {
		const menu = getHealMenu(paramsOf(packetOf({
			health: { current: 220, max: 220 },
			affectionSheet: sheet(REMEDY_SOURCES.CITY_INN),
			doctorPrice: 1_234_567
		}, [ReactionCollectorDoctorReaction.name]), lng));
		if (!("containers" in menu)) {
			throw new Error("Expected a Components V2 care menu");
		}
		expect(menu.containers[1].toJSON().components).toContainEqual(expect.objectContaining({
			components: [expect.objectContaining({
				content: expect.stringMatching(/1\D?234\D?567/u)
			})],
			accessory: expect.objectContaining({
				custom_id: ReportCityMenuIds.DOCTOR_CONFIRM,
				label: expect.stringMatching(/^\D+$/u)
			})
		}));
	});

	it("offers an explicit paid consultation for missing health even without an affection", async () => {
		const packet = packetOf({
			health: { current: 45, max: 75 },
			doctorPrice: 700
		}, [ReactionCollectorDoctorReaction.name]);
		const container = new ContainerBuilder();
		addAffectionSection(container, packet.data.data as ReactionCollectorCityData, LANGUAGE.FRENCH);
		expect(rendered([container])).toContain(ReportCityMenuIds.HEAL_MENU);
		const menu = getHealMenu(paramsOf(packet));
		const text = rendered(menu.containers);
		expect(text).toContain(`45 → 75** ${CrowniclesIcons.unitValues.health}`);
		expect(text).toContain("(+30)");
		expect(text).toContain(`700${CrowniclesIcons.unitValues.money}`);
		expect(text).toContain('"label":"Payer"');
		expect(DiscordCollectorUtils.sendReaction).not.toHaveBeenCalled();
		await collectorOf(menu.createCollector).click(ReportCityMenuIds.DOCTOR_CONFIRM);
		expect(DiscordCollectorUtils.sendReaction).toHaveBeenCalledWith(packet, expect.anything(), "keycloak-id", expect.anything(), 0);
	});

	it("shows the cure at full health but disables spending while in debt", () => {
		const menu = getHealMenu(paramsOf(packetOf({
			health: { current: 75, max: 75 },
			doctorPrice: 700,
			affectionSheet: sheet(REMEDY_SOURCES.ANY_INN),
			notaryDebt: { debt: 20, money: 1000 }
		})));
		const text = rendered(menu.containers);
		expect(text).toContain("Guérison complète : **Blessé**");
		expect(text).toContain(`700${CrowniclesIcons.unitValues.money}`);
		expect(text).toContain("Réglez votre dette");
		expect(text).toContain('"disabled":true');
	});

	it("does not lead to the inn when no remedy waits there", () => {
		const menu = getHealMenu(paramsOf(packetOf({
			affectionSheet: sheet(REMEDY_SOURCES.ANY_INN),
			inns: [
				{
					innId: "1", meals: [], rooms: []
				}
			]
		})));

		expect(rendered(menu.containers)).not.toContain(`${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}1`);
	});

	it("only shows the affection and its deadline before opening the city care menu", () => {
		const container = new ContainerBuilder();
		addAffectionSection(container, packetOf({ affectionSheet: sheet(REMEDY_SOURCES.CITY_INN) }).data.data as ReactionCollectorCityData, LANGUAGE.FRENCH);
		const text = rendered([container]);

		expect(text).toContain("**Blessé** · Fin <t:");
		expect(text).not.toContain("**Lit**");
		expect(text).not.toContain("Vous subissez plus de dégâts.");
		expect(text).toContain(ReportCityMenuIds.HEAL_MENU);
	});

	it("adds nothing at the head of the city without an affection", () => {
		const container = new ContainerBuilder();
		addAffectionSection(container, packetOf({}).data.data as ReactionCollectorCityData, LANGUAGE.FRENCH);

		expect(container.toJSON().components).toEqual([]);
	});
});

describe("Restricted purchases at the notary", () => {
	it("leaves repayment, rent and guild funds available but hides personal purchases while in debt", () => {
		const menu = getManageHomeMenu(paramsOf(packetOf({
			notaryDebt: { debt: 8000, money: 7500 },
			home: { manage: { newPrice: 950, currentMoney: 7500, canBuy: true } },
			guildDomainNotary: { isChief: true, hasDomain: false, treasury: 2000, cost: 1000, canAfford: true },
			apartmentNotary: {
				forSale: { price: 6000, canAfford: true },
				ownedApartments: [
					{ apartmentId: 4, cityId: "seawynne", mapLocationId: 26, purchasePrice: 6000, accumulatedRent: 200, isRented: true, canClaim: true }
				]
			}
		})));
		const text = rendered(menu.containers);
		expect(text).not.toContain(ReportCityMenuIds.BUY_HOME);
		expect(text).not.toContain(ReportCityMenuIds.APARTMENT_BUY);
		expect(text).toContain(ReportCityMenuIds.NOTARY_REPAY_DEBT);
		expect(text).toContain(ReportCityMenuIds.APARTMENT_CLAIM_RENT_PREFIX);
		expect(text).toContain(ReportCityMenuIds.GUILD_DOMAIN_CONFIRM);
	});

	it("refuses every purchase, the rent still being claimable", () => {
		const menu = getManageHomeMenu(paramsOf(packetOf({
			home: {
				manage: {
					newPrice: 1200, currentMoney: 1500, canBuy: true
				}
			},
			apartmentNotary: {
				forSale: {
					price: 100, canAfford: true
				},
				ownedApartments: [
					{
						apartmentId: 4, mapLocationId: 1, accumulatedRent: 10, isRented: true, canClaim: true
					}
				]
			},
			notaryPurchaseRefusal: {
				affectionId: "drunk",
				refusal: {
					flag: "impairedJudgement", action: "notaryPurchase"
				}
			}
		} as Partial<ReactionCollectorCityData>, [ReactionCollectorCityBuyHomeReaction.name, ReactionCollectorApartmentClaimRentReaction.name])));
		const text = rendered(menu.containers);

		expect(text).toContain("Le notaire refuse de vous vendre un bien");
		expect(text).not.toContain(ReportCityMenuIds.BUY_HOME);
		expect(text).not.toContain(ReportCityMenuIds.APARTMENT_BUY);
		expect(text).toContain(ReportCityMenuIds.APARTMENT_CLAIM_RENT_PREFIX);
	});
});
