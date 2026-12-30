import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	CommandReportBigEventFightResultRes,
	CommandReportBigEventResultRes,
	CommandReportPacketReq
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorCreationPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ReactionCollectorBigEventData,
	ReactionCollectorBigEventPossibilityReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import i18n, { I18nCrowniclesOptions } from "../../translations/i18n";
import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, parseEmoji
} from "discord.js";
import { DiscordCache } from "../../bot/DiscordCache";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	asMinutes, minutesDisplayIntl, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	ReactionCollectorChooseDestinationReaction,
	ReactionCollectorStayInCityReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import {
	disableRows, DiscordCollectorUtils
} from "../../utils/DiscordCollectorUtils";
import { ReportConstants } from "../../../../Lib/src/constants/ReportConstants";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { Language } from "../../../../Lib/src/Language";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { getKarmaReputation } from "../../utils/KarmaDisplayUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { StringUtils } from "../../utils/StringUtils";
import {
	baseMoney, withMoneyBlessing
} from "../../utils/MoneyDisplayUtils";
import { getChoiceLabel } from "../../utils/MaskedChoicesUtils";
import { sendWithRemedies } from "../../utils/AffectionDetails";
import {
	formatActivityPause, formatAffectionNotice, formatDamage, withDamageCause
} from "../../utils/AlterationDisplayUtils";
import {
	FIGHT_AFFECTION_PERSPECTIVES, formatFighterAffection
} from "../../utils/FightAffectionDisplayUtils";
import { Constants } from "../../../../Lib/src/constants/Constants";

function choiceWarnings(data: ReactionCollectorBigEventData, lng: Language): string {
	const warnings = data.warnings ?? {};
	const decisions = [
		[data.choicesMasked, "models:alterations.effects.masksChoices"],
		[warnings.randomChoice, "models:alterations.effects.randomBigEventChoiceChance"],
		[warnings.randomDestination, "commands:report.status.destination"],
		[warnings.fleesFight, "commands:report.status.flee"]
	] as const;
	const effects = decisions.filter(([enabled]) => enabled).map(([, key]) => i18n.t(key, { lng }));
	if (warnings.fight) {
		effects.push(i18n.t("commands:report.status.fight", {
			lng, effect: formatFighterAffection(warnings.fight, FIGHT_AFFECTION_PERSPECTIVES.SELF, lng)
		}));
	}
	return StringUtils.joinLines(effects.map(effect => effect && i18n.t("commands:report.status.decision", {
		lng, effect
	})));
}

async function getPacket(interaction: CrowniclesInteraction): Promise<CommandReportPacketReq> {
	await interaction.deferReply();
	return makePacket(CommandReportPacketReq, {});
}

/**
 * Display the big event collector that allows the player to choose the possibility of the big event
 * @param context
 * @param packet
 */
export async function createBigEventCollector(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;
	const data = packet.data.data as ReactionCollectorBigEventData;
	const reactions = packet.reactions.map(reaction => reaction.data) as ReactionCollectorBigEventPossibilityReaction[];

	const rows = [new ActionRowBuilder<ButtonBuilder>()];
	const introKey = data.introVariant ? `introVariants.${data.introVariant}` : "text";
	const intro = i18n.t(`events:${data.eventId}.${introKey}`, { lng });
	const choices: string[] = [];
	for (const possibility of reactions) {
		if (possibility.name !== ReportConstants.END_POSSIBILITY_ID) {
			const emoji = CrowniclesIcons.events[data.eventId.toString()][possibility.name] as string;

			const button = new ButtonBuilder()
				.setEmoji(parseEmoji(emoji)!)
				.setCustomId(possibility.name)
				.setStyle(ButtonStyle.Secondary);

			DiscordCollectorUtils.addButtonToRow(rows, button);

			const reactionText = `${emoji} ${getChoiceLabel(i18n.t(`events:${data.eventId}.possibilities.${possibility.name}.text`, {
				lng
			}), data.choicesMasked, lng)}`;
			choices.push(reactionText);
		}
	}

	const content = i18n.t("commands:report.doEvent", {
		lng,
		event: StringUtils.joinParagraphs([
			intro,
			choiceWarnings(data, lng),
			StringUtils.joinLines(choices)
		]),
		pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng)
	});
	const msgOptions = {
		...content.length > Constants.DM.MAX_MESSAGE_LENGTH_ALLOWED ? { embeds: [new CrowniclesEmbed().setDescription(content)] } : { content },
		components: rows
	};

	// Can be from a string select menu when the player started the event from a city
	const msg = context.discord?.stringSelectMenuInteraction ? await interaction.followUp(msgOptions) : await interaction.editReply(msgOptions);
	if (!msg) {
		return null;
	}

	let responded = false; // To avoid concurrence between the button controller and reaction controller
	const respondToEvent = (possibilityName: string, buttonInteraction: ButtonInteraction | null): void => {
		if (!responded) {
			responded = true;
			DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId!, buttonInteraction, reactions.findIndex(reaction => reaction.name === possibilityName));
		}
	};

	const buttonCollector = msg.createMessageComponentCollector({
		time: packet.endTime - Date.now()
	});

	const endCollector = msg.createReactionCollector({
		time: packet.endTime - Date.now(),
		filter: (reaction, user) => reaction.emoji.name === CrowniclesIcons.messages.notReplied && user.id === interaction.user.id
	});

	buttonCollector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}

		await DiscordCollectorUtils.deferReply(buttonInteraction);
		respondToEvent(buttonInteraction.customId, buttonInteraction);
	});

	endCollector.on("collect", () => {
		respondToEvent(ReportConstants.END_POSSIBILITY_ID, null);
	});

	buttonCollector.on("end", async () => {
		// Disable buttons instead of removing them
		disableRows(rows);

		await msg.edit({ components: rows });
	});

	return [buttonCollector, endCollector];
}

type Condition = boolean | number | undefined;
type ConditionTriplet = [Condition, string, Omit<I18nCrowniclesOptions, "lng">];

/**
 * Values displayed after a big event outcome or after the fight it triggered
 */
type ReportResultValues = Pick<CommandReportBigEventResultRes, "money" | "moneyBlessingBonus" | "health" | "extraDamage" | "experience" | "effect">
	& Partial<Pick<CommandReportBigEventResultRes, "score" | "energy" | "gems" | "tokens" | "materials" | "petLove" | "karma" | "karmaTier">>
	& Partial<Pick<CommandReportBigEventFightResultRes, "lostScore">>;

function getScoreAndMoneyTriplets(packet: ReportResultValues): ConditionTriplet[] {
	return [
		[
			packet.score,
			"points",
			{ score: packet.score }
		],
		[
			packet.lostScore,
			"scoreLostByDeath",
			{ score: packet.lostScore }
		],
		[
			packet.money < 0,
			"moneyLoose",
			{ money: -packet.money }
		],
		[
			packet.money > 0,
			"money",
			{ money: baseMoney(packet.money, packet.moneyBlessingBonus) }
		]
	];
}

function getStatsTriplets(packet: ReportResultValues, lng: Language): ConditionTriplet[] {
	return [
		[
			packet.health < 0,
			"healthLoose",
			{ health: formatDamage(-packet.health, packet.extraDamage, lng) }
		],
		[
			packet.health > 0,
			"health",
			{ health: packet.health }
		],
		[
			packet.energy,
			"energy",
			{ energy: packet.energy }
		],
		[
			packet.gems,
			"gems",
			{ gems: packet.gems }
		],
		[
			packet.tokens,
			"tokens",
			{ tokens: packet.tokens }
		],
		[
			packet.experience,
			"experience",
			{ experience: packet.experience }
		],
		[
			packet.effect?.name === Effect.OCCUPIED.id,
			"timeLost",
			{ timeLost: packet.effect ? minutesDisplayIntl(packet.effect.time, lng) : 0 }
		]
	];
}

/**
 * The pet love and the karma never show their value, only whether they grow or shrink. The karma also tells what people
 * now think of the player
 */
function getTrendTriplets(packet: ReportResultValues, lng: Language): ConditionTriplet[] {
	const reputation = getKarmaReputation(packet, lng);
	return [
		[
			(packet.petLove ?? 0) > 0,
			"petLove",
			{}
		],
		[
			(packet.petLove ?? 0) < 0,
			"petLoveLost",
			{}
		],
		[
			(packet.karma ?? 0) > 0,
			"karmaUp",
			{}
		],
		[
			(packet.karma ?? 0) < 0,
			"karmaDown",
			{}
		],
		[
			reputation !== "",
			"karmaReputation",
			{ reputation }
		]
	];
}

function getMaterialTriplets(packet: ReportResultValues): ConditionTriplet[] {
	return (packet.materials ?? []).map((material): ConditionTriplet => [
		material.quantity !== 0,
		material.quantity < 0 ? "materialLost" : "materialWon",
		{
			materialId: material.materialId,
			quantity: Math.abs(material.quantity)
		}
	]);
}

function getReportResultConditionTriplets(packet: ReportResultValues, lng: Language): ConditionTriplet[] {
	return [
		...getScoreAndMoneyTriplets(packet),
		...getStatsTriplets(packet, lng),
		...getTrendTriplets(packet, lng),
		...getMaterialTriplets(packet)
	];
}

function formatReportResult(packet: ReportResultValues, lng: Language): string {
	return getReportResultConditionTriplets(packet, lng)
		.map(triplet => triplet[0]
			? i18n.t(`commands:report.${triplet[1]}`, {
				lng,
				...triplet[2]
			})
			: "")
		.join("");
}

type EventResult = CommandReportBigEventResultRes | CommandReportBigEventFightResultRes;

function resultStatus(packet: EventResult, lng: Language): string {
	if (packet.affectionNotice) {
		return formatAffectionNotice(packet.affectionNotice, lng);
	}
	const { effect } = packet;
	if (!effect || effect.name === Effect.OCCUPIED.id) {
		return "";
	}
	return Effect.getById(effect.name)?.isActivity()
		? formatActivityPause(effect.name, Date.now() + minutesToMilliseconds(asMinutes(effect.time)), lng)
		: "";
}

async function sendEventResult(interaction: CrowniclesInteraction, packet: EventResult, content: string, context: PacketContext): Promise<void> {
	const lng = interaction.userLanguage;
	const status = StringUtils.joinLines([
		resultStatus(packet, lng),
		packet.debtNowRepayable && i18n.t("commands:report.debt.nowRepayable", { lng })
	]);
	const click = "won" in packet ? null : MessagesUtils.getButtonClick(context);
	await sendWithRemedies(interaction, packet.affectionNotice?.sheet, {
		content: withMoneyBlessing(withDamageCause(content, packet.extraDamage, lng), packet.moneyBlessingBonus, lng),
		...status ? { embeds: [new CrowniclesEmbed().setDescription(status)] } : {}
	}, options => click ? click.editReply(options) : interaction.channel.send(options));
}

function formatFightResult(packet: CommandReportBigEventFightResultRes, lng: Language, pseudo: string): string {
	return StringUtils.joinLines([
		packet.fledAffectionId && i18n.t("commands:report.fledFight", {
			lng,
			affectionId: packet.fledAffectionId
		}),
		i18n.t("commands:report.doPossibility", {
			lng,
			pseudo,
			result: formatReportResult(packet, lng),
			event: i18n.t(`events:${packet.eventId}.possibilities.${packet.possibilityId}.fights.${packet.outcomeId}.${packet.won ? "won" : "lost"}`, { lng }),
			emoji: CrowniclesIcons.monsters[packet.monsterId],
			alte: ""
		})
	]);
}

/**
 * Display the result of the fight a big event outcome triggered
 * @param packet
 * @param context
 */
export async function reportFightResult(packet: CommandReportBigEventFightResultRes, context: PacketContext): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction || !context.keycloakId) {
		return;
	}
	const lng = interaction.userLanguage;
	const pseudo = await DisplayUtils.getEscapedUsername(context.keycloakId, lng);
	await sendEventResult(interaction, packet, formatFightResult(packet, lng, pseudo), context);
}

/**
 * Display the result of the big event
 * @param packet
 * @param context
 */
export async function reportResult(packet: CommandReportBigEventResultRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;

	const result = formatReportResult(packet, lng);

	const content = StringUtils.joinLines([
		packet.randomChoiceAffectionId ? i18n.t(`commands:report.randomChoice.${packet.randomChoiceAffectionId}`, { lng }) : null,
		i18n.t("commands:report.doPossibility", {
			lng,
			pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng),
			result,
			event: i18n.t(`events:${packet.eventId}.possibilities.${packet.possibilityId}.outcomes.${packet.outcomeId}`, { lng }),
			emoji: packet.possibilityId === ReportConstants.END_POSSIBILITY_ID
				? CrowniclesIcons.events[packet.eventId].end[packet.outcomeId]
				: CrowniclesIcons.events[packet.eventId][packet.possibilityId] as string,
			alte: ""
		})
	]);

	await sendEventResult(interaction, packet, content, context);
}

/**
 * Display the travel destination collector that allows the player to choose the destination of his next trip
 * @param context
 * @param packet
 */
export async function chooseDestinationCollector(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;

	const embed = new CrowniclesEmbed();
	embed.formatAuthor(i18n.t("commands:report.destinationTitle", {
		lng,
		pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng)
	}), interaction.user);
	embed.setDescription(`${i18n.t("commands:report.chooseDestinationIndications", { lng })}\n\n`);

	return await DiscordCollectorUtils.createChoiceListCollector(interaction, {
		packet,
		context
	}, {
		embed,
		items: packet.reactions.map(reaction => {
			if (reaction.type === ReactionCollectorStayInCityReaction.name) {
				return i18n.t("commands:report.city.stayInCityChoice", { lng });
			}
			const destinationReaction = reaction.data as ReactionCollectorChooseDestinationReaction;

			// If the trip duration is hidden, the translation module is used with a 2 hours placeholder and the 2 is replaced by a ? afterward
			const duration = destinationReaction.tripDuration
				? minutesDisplayIntl(destinationReaction.tripDuration, lng)
				: minutesDisplayIntl(120, lng)
					.replace("2", "?");
			return i18n.t("commands:report.destinationChoice", {
				lng,
				mapTypeIcon: CrowniclesIcons.mapTypes[destinationReaction.mapTypeId],
				location: i18n.t(`models:map_locations.${destinationReaction.mapId}.name`, { lng }),
				duration,
				biomes: destinationReaction.biomes.map(biome => CrowniclesIcons.expedition.locations[biome]).join("")
			});
		})
	}, {
		refuse: { can: false },
		deferUpdate: true
	});
}

export async function stayInCity(context: PacketContext): Promise<void> {
	const lng = context.discord!.language!;
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!)!;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.city.stayTitle", {
			pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng),
			lng
		}), interaction.user)
		.setDescription(i18n.t("commands:report.city.stayDescription", {
			lng
		}));
	await interaction.followUp({
		embeds: [embed]
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("report"),
	getPacket,
	mainGuildCommand: false
};
