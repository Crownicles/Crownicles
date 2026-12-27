import { CommandReportTravelSummaryRes } from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { HEALTH_ALERTS } from "../../../../../../Lib/src/constants/RespawnConstants";
import { HealsInReach } from "../../../../../../Lib/src/types/HealthAlertData";
import { Language } from "../../../../../../Lib/src/Language";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { StringUtils } from "../../../../utils/StringUtils";

const HEALS: readonly (keyof HealsInReach)[] = [
	"potion",
	"inn",
	"homeBed"
];

/**
 * The heals in reach, the inn and the bed being in the city the player is heading to
 */
function formatHeals(heals: HealsInReach, mapLocationId: number, lng: Language): string[] {
	return HEALS
		.filter(heal => heals[heal])
		.map(heal => i18n.t(`commands:report.healthAlert.heals.${heal}`, {
			lng, mapLocationId
		}));
}

function addHealthAlertField(travelEmbed: CrowniclesEmbed, packet: CommandReportTravelSummaryRes, lng: Language): void {
	const healthAlert = packet.healthAlert;
	if (!healthAlert) {
		return;
	}
	const heals = healthAlert.heals ? formatHeals(healthAlert.heals, packet.endMap.id, lng) : [];
	if (healthAlert.alert === HEALTH_ALERTS.ONE_HIT) {
		travelEmbed.addFields({
			name: i18n.t("commands:report.healthAlert.oneHitTitle", { lng }),
			value: heals.length > 0
				? i18n.t("commands:report.healthAlert.oneHitWithHeals", {
					lng, heals: StringUtils.joinLines(heals)
				})
				: i18n.t("commands:report.healthAlert.oneHit", { lng }),
			inline: false
		});
		return;
	}
	travelEmbed.addFields({
		name: i18n.t("commands:report.healthAlert.lowHealthTitle", { lng }),
		value: heals.length > 0
			? i18n.t("commands:report.healthAlert.lowHealthWithHeals", {
				lng, heals: StringUtils.joinLines(heals)
			})
			: i18n.t(packet.debt ? "commands:report.healthAlert.lowHealthWithoutHealsInDebt" : "commands:report.healthAlert.lowHealthWithoutHeals", { lng }),
		inline: false
	});
}

function addDebtField(travelEmbed: CrowniclesEmbed, packet: CommandReportTravelSummaryRes, lng: Language): void {
	if (!packet.debt) {
		return;
	}
	travelEmbed.addFields({
		name: i18n.t("commands:report.debt.title", { lng }),
		value: i18n.t(packet.debtShortfall === 0 ? "commands:report.debt.enough" : "commands:report.debt.description", {
			lng, debt: packet.debt, missing: packet.debtShortfall ?? packet.debt
		}),
		inline: false
	});
}

/**
 * Show in the report what threatens the player since the death rework: the health alert, and the debt left by a former death
 * @param travelEmbed
 * @param packet
 * @param lng
 */
export function addDeathThreatFields(travelEmbed: CrowniclesEmbed, packet: CommandReportTravelSummaryRes, lng: Language): void {
	addHealthAlertField(travelEmbed, packet, lng);
	addDebtField(travelEmbed, packet, lng);
}
