import {
	ButtonStyle, ContainerBuilder, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder
} from "discord.js";
import {
	getNotaryRepayment, NotaryDebtData, ReactionCollectorNotaryRepayDebtReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../../../../Lib/src/Language";
import i18n from "../../../../translations/i18n";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import { addCitySection } from "../ReportCityMenu";
import { ReportCityMenuIds } from "../ReportCityMenuConstants";
import { CityCollectorHandlerParams } from "../ReportCityMenuTypes";

/**
 * Show the debt owed at the notary since a death, with the button to repay it with the money carried
 * @param container
 * @param notaryDebt
 * @param lng
 */
export function addNotaryDebtSection(container: ContainerBuilder, notaryDebt: NotaryDebtData | undefined, lng: Language): void {
	if (!notaryDebt) {
		return;
	}
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	container.addTextDisplayComponents(
		new TextDisplayBuilder().setContent(i18n.t("commands:report.city.homes.notaryDebt.sectionTitle", { lng }))
	);
	const amount = getNotaryRepayment(notaryDebt);
	const remaining = notaryDebt.debt - amount;
	const canRepay = amount > 0;
	addCitySection({
		container,
		text: canRepay
			? i18n.t("commands:report.city.homes.notaryDebt.description", {
				lng, ...notaryDebt, remaining
			})
			: i18n.t("commands:report.city.homes.notaryDebt.noMoney", {
				lng, remaining
			}),
		emoji: CrowniclesIcons.city.apartmentNotary.repayDebt,
		customId: ReportCityMenuIds.NOTARY_REPAY_DEBT,
		buttonLabel: i18n.t(remaining === 0
			? "commands:report.city.homes.notaryDebt.settleButtonLabel"
			: "commands:report.city.homes.notaryDebt.repayButtonLabel", {
			lng, amount
		}),
		buttonStyle: canRepay ? ButtonStyle.Success : ButtonStyle.Secondary,
		disabled: !canRepay
	});
}

/**
 * Send the repayment of the debt to Core, which repays as much of it as the money carried covers
 * @param params
 */
export async function handleNotaryRepayDebt(params: CityCollectorHandlerParams): Promise<void> {
	const {
		buttonInteraction, context, packet
	} = params;
	await DiscordCollectorUtils.deferReply(buttonInteraction);
	const reactionIndex = packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorNotaryRepayDebtReaction.name);
	if (reactionIndex !== -1 && context.keycloakId) {
		DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId, buttonInteraction, reactionIndex);
	}
}
