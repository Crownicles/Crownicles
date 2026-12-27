import {
	describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/CrowniclesShard", () => ({
	keycloakConfig: {},
	shardId: 0
}));

import { addDeathThreatFields } from "../../../src/commands/player/report/travel/DeathThreatFields";
import { shouldShowManageHomeMenu } from "../../../src/commands/player/report/ReportCityMenu";
import { CrowniclesEmbed } from "../../../src/messages/CrowniclesEmbed";
import { CommandReportTravelSummaryRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { HEALTH_ALERTS } from "../../../../Lib/src/constants/RespawnConstants";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { LANGUAGE } from "../../../../Lib/src/Language";
import {
	addNotaryDebtSection, handleNotaryRepayDebt
} from "../../../src/commands/player/report/cityMenu/NotaryDebtSection";
import { ReportCityMenuIds } from "../../../src/commands/player/report/ReportCityMenuConstants";
import { DiscordCollectorUtils } from "../../../src/utils/DiscordCollectorUtils";
import { ContainerBuilder } from "discord.js";
import { ReactionCollectorNotaryRepayDebtReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import type { CityCollectorHandlerParams } from "../../../src/commands/player/report/ReportCityMenuTypes";

const CLAIRE_DE_VILLE = 23;

function fieldsOf(packet: Partial<CommandReportTravelSummaryRes>): {
	name: string; value: string;
}[] {
	const embed = new CrowniclesEmbed();
	addDeathThreatFields(embed, {
		endMap: {
			id: CLAIRE_DE_VILLE, type: "ci"
		},
		...packet
	} as CommandReportTravelSummaryRes, LANGUAGE.FRENCH);
	return embed.data.fields ?? [];
}

describe("addDeathThreatFields", () => {
	it("adds nothing for a healthy player without debt", () => {
		expect(fieldsOf({})).toEqual([]);
	});

	it("lists the heals in reach under the low health alert, the inn and the bed in the city the player is heading to", () => {
		const [alert] = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.LOW_HEALTH,
				heals: {
					potion: true, inn: true, homeBed: false
				}
			}
		});

		expect(alert.name).toContain("Il vous reste peu de vie");
		expect(alert.value).toContain(CrowniclesIcons.itemCategories[2]);
		expect(alert.value).toContain(CrowniclesIcons.city.inn);
		expect(alert.value).toContain("Claire de Ville");
		expect(alert.value).not.toContain(CrowniclesIcons.city.homeUpgrades.bed);
	});

	it("tells a player with low health and no heal in reach what to look for", () => {
		const [alert] = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.LOW_HEALTH,
				heals: {
					potion: false, inn: false, homeBed: false
				}
			}
		});

		expect(alert.value).toContain("Aucun soin");
		expect(alert.value).toContain("auberge de la prochaine ville");
	});

	it("never sends a player in debt to the inn, which refuses their frozen money", () => {
		const [alert] = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.LOW_HEALTH,
				heals: {
					potion: false, inn: false, homeBed: false
				}
			},
			debt: 4000
		});

		expect(alert.value).toContain("argent gelé");
		expect(alert.value).not.toContain("prochaine ville");
	});

	it("only hints that a single hit can kill, and shows the debt owed at the notary", () => {
		const fields = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.ONE_HIT,
				heals: {
					potion: false, inn: false, homeBed: false
				}
			},
			debt: 4200, debtShortfall: 1200
		});

		expect(fields).toHaveLength(2);
		expect(fields[0].value).toContain("Un seul coup");
		expect(fields[1].value).toMatch(/4\s200/u);
		expect(fields[1].value).toMatch(/manque.*1\s200/u);
	});

	it("lists the heals in reach when a single hit can kill", () => {
		const [alert] = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.ONE_HIT,
				heals: {
					potion: true, inn: false, homeBed: false
				}
			}
		});

		expect(alert.value).toContain("Un seul coup");
		expect(alert.value).toContain("Des soins sont à votre portée");
		expect(alert.value).toContain(CrowniclesIcons.itemCategories[2]);
		expect(alert.value).not.toContain(CrowniclesIcons.city.inn);
	});

	it("only warns when a single hit can kill and no heal is in reach", () => {
		const [alert] = fieldsOf({
			healthAlert: {
				alert: HEALTH_ALERTS.ONE_HIT,
				heals: {
					potion: false, inn: false, homeBed: false
				}
			}
		});

		expect(alert.value).toContain("Un seul coup");
		expect(alert.value).not.toContain("Des soins");
	});

	it("points to the next notary when the player can settle", () => {
		const [field] = fieldsOf({ debt: 400, debtShortfall: 0 });
		expect(field.value).toContain("prochaine ville");
		expect(field.value).toContain("solder");
	});
});

describe("shouldShowManageHomeMenu", () => {
	// Only the fields the notary decision reads: a whole city data needs every service of a city
	const cityData = (notaryDebt?: ReactionCollectorCityData["notaryDebt"]): ReactionCollectorCityData => ({
		home: {},
		apartmentNotary: { ownedApartments: [] },
		...notaryDebt ? { notaryDebt } : {}
	}) as unknown as ReactionCollectorCityData;

	it("shows the notary of any city to a player who owes a debt", () => {
		expect(shouldShowManageHomeMenu(cityData({
			debt: 300, money: 0
		}))).toBe(true);
		expect(shouldShowManageHomeMenu(cityData())).toBe(false);
	});
});

describe("notary debt section", () => {
	function render(notaryDebt?: ReactionCollectorCityData["notaryDebt"]): string {
		const container = new ContainerBuilder();
		addNotaryDebtSection(container, notaryDebt, LANGUAGE.FRENCH);
		return JSON.stringify(container.toJSON());
	}

	it("offers to repay the debt with the money carried", () => {
		const rendered = render({
			debt: 4000, money: 1500
		});

		expect(rendered).toContain(ReportCityMenuIds.NOTARY_REPAY_DEBT);
		expect(rendered).toMatch(/Versement : \*\*1\s500\*\*/u);
		expect(rendered).toMatch(/Dette : \*\*4\s000 → 2\s500\*\*/u);
		expect(rendered).toContain('"label":"Verser"');
		expect(rendered).toContain("\"disabled\":false");
	});

	it("offers to settle for the debt rather than the whole purse", () => {
		const rendered = render({ debt: 400, money: 800 });
		expect(rendered).toContain("Versement : **400**");
		expect(rendered).toContain("Dette : **400 → 0**");
		expect(rendered).toContain('"label":"Solder"');
	});

	it("disables the repayment of a player who carries no coin, and shows nothing without debt", () => {
		const rendered = render({
			debt: 4000, money: 0
		});
		expect(rendered).toContain("\"disabled\":true");
		expect(rendered).not.toContain("Versement :");
		expect(rendered).toMatch(/4\s000/u);
		expect(render()).toBe(JSON.stringify(new ContainerBuilder().toJSON()));
	});

	it("sends the repayment reaction to Core", async () => {
		vi.spyOn(DiscordCollectorUtils, "deferReply").mockResolvedValue(undefined);
		const sendReaction = vi.spyOn(DiscordCollectorUtils, "sendReaction").mockReturnValue(undefined);

		// Only the fields the repayment reads: a whole handler needs a live Discord collector and nested menus
		const params = {
			buttonInteraction: {},
			context: { keycloakId: "indebted" },
			packet: {
				reactions: [{ type: "other" }, { type: ReactionCollectorNotaryRepayDebtReaction.name }]
			}
		} as unknown as CityCollectorHandlerParams;

		await handleNotaryRepayDebt(params);

		expect(sendReaction).toHaveBeenCalledWith(params.packet, params.context, "indebted", params.buttonInteraction, 1);
	});
});
