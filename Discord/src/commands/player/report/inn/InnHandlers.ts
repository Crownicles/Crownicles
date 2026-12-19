import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCatchUpSleepRes,
	CommandReportDoctorRes,
	CommandReportEatInnMealRes,
	CommandReportSleepRoomRes
} from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { DisplayUtils } from "../../../../utils/DisplayUtils";
import { MessagesUtils } from "../../../../utils/MessagesUtils";
import {
	escapeUsername, StringUtils
} from "../../../../utils/StringUtils";

export async function handleDoctor(packet: CommandReportDoctorRes, context: PacketContext): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.setTitle(i18n.t("commands:doctor.title", { lng }))
		.setDescription(StringUtils.joinLines([
			i18n.t("commands:doctor.result", {
				lng, price: packet.moneySpent, health: packet.health
			}),
			packet.curedAffectionId && i18n.t("commands:doctor.cured", {
				lng, affection: i18n.t(`models:alterations.names.${packet.curedAffectionId}`, { lng })
			})
		]));
	await interaction.editReply({ embeds: [embed] });
}

export async function handleEatInnMeal(packet: CommandReportEatInnMealRes, context: PacketContext): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;

	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.city.inns.eatMealTitle", {
			lng,
			pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng)
		}), interaction.user)
		.setDescription(i18n.t("commands:report.city.inns.eatMealDescription", {
			lng,
			energy: packet.energy,
			price: packet.moneySpent
		}));

	await interaction.editReply({
		embeds: [embed]
	});
}

export async function handleInnRoom(packet: CommandReportSleepRoomRes, context: PacketContext): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;

	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.city.inns.roomTitle", {
			lng,
			pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng)
		}), interaction.user)
		.setDescription(StringUtils.joinParagraphs([
			i18n.t(`commands:report.city.inns.roomsStories.${packet.roomId}`, {
				lng
			}),
			i18n.t("commands:report.city.inns.roomEndStory", {
				lng,
				health: packet.health,
				price: packet.moneySpent
			})
		]));

	await interaction.editReply({
		embeds: [embed]
	});
}

/**
 * A tired player took a bed during its cooldown (inn room, home or apartment bed): they only catch up their sleep
 */
export async function handleCatchUpSleep(packet: CommandReportCatchUpSleepRes, context: PacketContext): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.catchUpSleepTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(StringUtils.joinParagraphs([
			i18n.t("commands:report.catchUpSleepDescription", {
				lng,
				time: i18n.formatDuration(packet.sleepMinutes, lng)
			}),
			packet.moneySpent
				? i18n.t("commands:report.catchUpSleepPrice", {
					lng,
					price: packet.moneySpent
				})
				: null
		]));

	await interaction.editReply({
		embeds: [embed]
	});
}
