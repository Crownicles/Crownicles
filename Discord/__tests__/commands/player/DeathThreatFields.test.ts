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
	});

	it("only hints that a single hit can kill, and shows the debt owed at the notary", () => {
		const fields = fieldsOf({
			healthAlert: { alert: HEALTH_ALERTS.ONE_HIT },
			debt: 4200
		});

		expect(fields).toHaveLength(2);
		expect(fields[0].value).toContain("Un seul coup");
		expect(fields[1].value).toMatch(/4\s200/u);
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
