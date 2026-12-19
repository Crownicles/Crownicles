import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, Message, parseEmoji
} from "discord.js";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffPacketReq,
	CommandReportTravelSummaryRes,
	CommandReportUseTokensPacketReq,
	CommandReportWakeUpPacketReq,
	ProlongedAffectionData,
	SetOffCostData
} from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import { Effect } from "../../../../../../Lib/src/types/Effect";
import { Constants } from "../../../../../../Lib/src/constants/Constants";
import { Language } from "../../../../../../Lib/src/Language";
import { MessageFlags } from "discord-api-types/v10";
import {
	escapeUsername, StringUtils
} from "../../../../utils/StringUtils";
import {
	asMilliseconds,
	hoursToMilliseconds,
	asHours,
	millisecondsToHours,
	millisecondsToMinutes,
	printTimeBeforeDate
} from "../../../../../../Lib/src/utils/TimeUtils";
import { DiscordCache } from "../../../../bot/DiscordCache";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { DisplayUtils } from "../../../../utils/DisplayUtils";
import {
	effectsErrorTextValue, sendInteractionNotForYou
} from "../../../../utils/ErrorUtils";
import { PacketUtils } from "../../../../utils/PacketUtils";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import {
	formatActivityTimeLeft, formatAffectionHeadline, formatAffectionSheet
} from "../../../../utils/AlterationDisplayUtils";
import { addDeathThreatFields } from "./DeathThreatFields";

const TRAVEL_BUTTON_IDS = {
	USE_TOKENS: "useTokens",
	HEAL: "heal",
	WAKE_UP: "wakeUp",
	SET_OFF: "setOff"
} as const;

type TravelButtonId = typeof TRAVEL_BUTTON_IDS[keyof typeof TRAVEL_BUTTON_IDS];

// « Se soigner » only shows the sheet of the affection: every other button sends a request to Core
type TravelRequestButtonId = Exclude<TravelButtonId, typeof TRAVEL_BUTTON_IDS.HEAL>;

/**
 * The request each button of the travel summary sends to Core
 */
const TRAVEL_BUTTON_REQUESTS: Record<TravelRequestButtonId, () => CrowniclesPacket> = {
	[TRAVEL_BUTTON_IDS.USE_TOKENS]: () => makePacket(CommandReportUseTokensPacketReq, {}),
	[TRAVEL_BUTTON_IDS.WAKE_UP]: () => makePacket(CommandReportWakeUpPacketReq, {}),
	[TRAVEL_BUTTON_IDS.SET_OFF]: () => makePacket(CommandReportSetOffPacketReq, {})
};

type FieldsArguments = {
	packet: CommandReportTravelSummaryRes;
	lng: Language;
	travelEmbed: CrowniclesEmbed;
};

function isCurrentlyInEffect(packet: CommandReportTravelSummaryRes, now: number): boolean {
	const effectStartTime = packet.effectEndTime && packet.effectDuration ? packet.effectEndTime - packet.effectDuration : 0;
	return !(now < effectStartTime || now > (packet.effectEndTime ?? 0));
}

function computePlayerTravelledTime(packet: CommandReportTravelSummaryRes, now: number, isInEffectTime: boolean): number {
	let playerTravelledTime = now - packet.startTime;
	const effectStartTime = packet.effectEndTime && packet.effectDuration ? packet.effectEndTime - packet.effectDuration : 0;
	if (now > (packet.effectEndTime ?? 0)) {
		playerTravelledTime -= packet.effectDuration ?? 0;
	}
	else if (isInEffectTime) {
		playerTravelledTime -= now - effectStartTime;
	}
	return playerTravelledTime;
}

function formatRemainingTime(playerRemainingTravelTime: number): string {
	const remainingHours = Math.max(Math.floor(millisecondsToHours(asMilliseconds(playerRemainingTravelTime))), 0);
	const remainingTravelMs = asMilliseconds(playerRemainingTravelTime - hoursToMilliseconds(asHours(remainingHours)));
	let remainingMinutes = Math.floor(millisecondsToMinutes(remainingTravelMs));
	if (remainingMinutes === 60) {
		remainingMinutes = 59;
	}
	if (remainingMinutes <= 0 && remainingHours === 0) {
		remainingMinutes = 1;
	}
	return `**[${remainingHours}h${remainingMinutes < 10 ? "0" : ""}${remainingMinutes}]**`;
}

function getPlayerPositionEmoji(packet: CommandReportTravelSummaryRes, isInEffectTime: boolean): string {
	if (isInEffectTime) {
		return CrowniclesIcons.effects[packet.effect!];
	}
	return packet.isOnBoat ? "🚢" : "🧍";
}

function buildTravelPathSquares(
	packet: CommandReportTravelSummaryRes, playerIndex: number, isInEffectTime: boolean, timeRemainingString: string
): string {
	const playerEmoji = getPlayerPositionEmoji(packet, isInEffectTime);
	const middleIndex = Math.floor(Constants.REPORT.PATH_SQUARE_COUNT / 2) - 1;
	let str = "";
	for (let j = 0; j < Constants.REPORT.PATH_SQUARE_COUNT; ++j) {
		str += j === playerIndex ? playerEmoji : "■";
		if (j === middleIndex) {
			str += timeRemainingString;
		}
	}
	return str;
}

function generateTravelPathString(packet: CommandReportTravelSummaryRes, now: number): string {
	const tripDuration = packet.arriveTime - packet.startTime - (packet.effectDuration ?? 0);
	const isInEffectTime = isCurrentlyInEffect(packet, now);
	const playerTravelledTime = computePlayerTravelledTime(packet, now, isInEffectTime);
	const playerRemainingTravelTime = tripDuration - playerTravelledTime;

	const percentage = Math.min(playerTravelledTime / tripDuration, 1);
	const playerIndex = Math.floor(Constants.REPORT.PATH_SQUARE_COUNT * percentage);
	const timeRemainingString = formatRemainingTime(playerRemainingTravelTime);

	const squares = buildTravelPathSquares(packet, playerIndex, isInEffectTime, timeRemainingString);
	return `${CrowniclesIcons.mapTypes[packet.startMap.type]} ${squares} ${CrowniclesIcons.mapTypes[packet.endMap.type]}`;
}

function manageMainSummaryText({
	packet,
	lng,
	travelEmbed
}: FieldsArguments, escapedPseudo: string, now: number): void {
	if (packet.effect && packet.effectEndTime && isCurrentlyInEffect(packet, now)) {
		if (Effect.getById(packet.effect)?.isActivity()) {
			travelEmbed.addFields({
				name: i18n.t("models:alterations.nameWithEmote", {
					lng, affectionId: packet.effect
				}),
				value: formatActivityTimeLeft(packet.effectEndTime, lng, now)
			});
			return;
		}
		const errorMessageObject = effectsErrorTextValue(escapedPseudo, lng, true, packet.effect, packet.effectEndTime - now);
		travelEmbed.addFields({
			name: errorMessageObject.title,
			value: errorMessageObject.description,
			inline: false
		});
		return;
	}
	if (packet.nextStopTime > packet.arriveTime) {
		travelEmbed.addFields({
			name: i18n.t("commands:report.travellingTitle", { lng }),
			value: i18n.t("commands:report.travellingDescriptionEndTravel", { lng })
		});
		return;
	}

	const timeBeforeSmallEvent = printTimeBeforeDate(packet.nextStopTime);
	travelEmbed.addFields({
		name: i18n.t("commands:report.travellingTitle", { lng }),
		value: packet.lastSmallEventId
			? i18n.t("commands:report.travellingDescription", {
				lng,
				smallEventEmoji: CrowniclesIcons.smallEvents[packet.lastSmallEventId],
				time: timeBeforeSmallEvent
			})
			: i18n.t("commands:report.travellingDescriptionWithoutSmallEvent", {
				lng,
				time: timeBeforeSmallEvent
			})
	});
}

function manageEndPathDescriptions({
	packet,
	lng,
	travelEmbed
}: FieldsArguments): void {
	travelEmbed.addFields({
		name: i18n.t("commands:report.startPoint", { lng }),
		value: `${CrowniclesIcons.mapTypes[packet.startMap.type]} ${i18n.t(`models:map_locations.${packet.startMap.id}.name`, { lng })}`,
		inline: true
	});
	travelEmbed.addFields({
		name: i18n.t("commands:report.endPoint", { lng }),
		value: `${CrowniclesIcons.mapTypes[packet.endMap.type]} ${i18n.t(`models:map_locations.${packet.endMap.id}.name`, { lng })}`,
		inline: true
	});
}

function addEnergyAndPointsFields(
	travelEmbed: CrowniclesEmbed,
	packet: CommandReportTravelSummaryRes,
	lng: Language
): void {
	if (packet.energy.show) {
		travelEmbed.addFields({
			name: i18n.t("commands:report.remainingEnergyTitle", { lng }),
			value: `${CrowniclesIcons.unitValues.energy} ${packet.energy.current} / ${packet.energy.max}`,
			inline: true
		});
	}
	if (packet.points.show) {
		travelEmbed.addFields({
			name: i18n.t("commands:report.collectedPointsTitle", { lng }),
			value: `${CrowniclesIcons.unitValues.score} ${DisplayUtils.formatNumber(packet.points.cumulated, lng)}`,
			inline: true
		});
	}
}

function addAffectionField({
	packet,
	lng,
	travelEmbed
}: FieldsArguments, now: number): void {
	if (!packet.affectionSheet) {
		return;
	}
	travelEmbed.addFields({
		name: i18n.t("commands:report.affectionTitle", { lng }),
		value: formatAffectionHeadline(packet.affectionSheet, lng, now),
		inline: false
	});
}

/**
 * What leaving the activity right now costs: the tiredness of a forced wake, the health of setting off on sore feet
 */
function formatExitDuration(milliseconds: number, lng: Language): string {
	return i18n.formatDuration(millisecondsToMinutes(asMilliseconds(milliseconds)), lng);
}

/**
 * The affection an exit only prolongs, and by how long, for its hint
 */
function prolongationParams(prolonged: ProlongedAffectionData | undefined, lng: Language): {
	affectionId?: string; time?: string;
} {
	return prolonged
		? {
			affectionId: prolonged.id,
			time: formatExitDuration(prolonged.extension, lng)
		}
		: {};
}

function formatWakeUpHint(wakeUp: NonNullable<CommandReportTravelSummaryRes["wakeUp"]>, lng: Language): string {
	return wakeUp.prolongedAffection
		? i18n.t("commands:report.wakeUpHintProlonging", {
			lng,
			...prolongationParams(wakeUp.prolongedAffection, lng)
		})
		: i18n.t("commands:report.wakeUpHint", {
			lng,
			time: formatExitDuration(wakeUp.tiredDuration, lng)
		});
}

function setOffHintKey(setOff: SetOffCostData): string {
	if (!setOff.canSetOff) {
		return "commands:report.setOffHintTooWeak";
	}
	return setOff.prolongedAffection ? "commands:report.setOffHintProlonging" : "commands:report.setOffHint";
}

function formatSetOffHint(setOff: SetOffCostData, lng: Language): string {
	return i18n.t(setOffHintKey(setOff), {
		lng,
		health: setOff.healthCost,
		...prolongationParams(setOff.prolongedAffection, lng)
	});
}

function addActivityExitsField({
	packet,
	lng,
	travelEmbed
}: FieldsArguments): void {
	const value = StringUtils.joinLines([
		packet.wakeUp && formatWakeUpHint(packet.wakeUp, lng),
		packet.setOff && formatSetOffHint(packet.setOff, lng)
	]);
	if (!value) {
		return;
	}
	travelEmbed.addFields({
		name: i18n.t("commands:report.activityExitsTitle", { lng }),
		value,
		inline: false
	});
}

/**
 * During the tutorial, the advice tells how to do the current mission; otherwise it is drawn at random
 */
function pickAdvice(packet: CommandReportTravelSummaryRes, lng: Language): string {
	const onboardingAdvice = packet.onboardingMission
		? i18n.tRecord("commands:report.onboardingAdvices", { lng })[packet.onboardingMission]
		: undefined;
	if (onboardingAdvice) {
		return onboardingAdvice;
	}
	const advices = i18n.tArray("advices:advices", {
		lng
	});
	return advices[Math.floor(Math.random() * advices.length)];
}

function addAdviceField(travelEmbed: CrowniclesEmbed, packet: CommandReportTravelSummaryRes, lng: Language): void {
	travelEmbed.addFields({
		name: i18n.t("commands:report.adviceTitle", { lng }),
		value: pickAdvice(packet, lng),
		inline: true
	});
}

interface ButtonConfig {
	customId: string;
	hasEnough: boolean;
	sufficientLabel: string;
	insufficientLabel: string;
	emoji: string;
	sufficientStyle: ButtonStyle;

	/**
	 * When `true`, the button stays clickable even if the player cannot
	 * afford the action (used by the token button to open the token
	 * merchant instead of just showing a disabled "not enough" label).
	 */
	enabledWhenInsufficient?: boolean;
}

function createCurrencyButton(config: ButtonConfig): ButtonBuilder {
	const interactive = config.hasEnough || config.enabledWhenInsufficient === true;
	return new ButtonBuilder()
		.setCustomId(config.customId)
		.setLabel(config.hasEnough ? config.sufficientLabel : config.insufficientLabel)
		.setEmoji(parseEmoji(config.emoji)!)
		.setStyle(config.hasEnough ? config.sufficientStyle : config.enabledWhenInsufficient ? ButtonStyle.Primary : ButtonStyle.Secondary)
		.setDisabled(!interactive);
}

type CurrencyButtonConfig = {
	resource: {
		canAfford: boolean;
	} | undefined;
	customId: string;
	sufficientLabelKey: string;
	insufficientLabelKey: string;
	emoji: string;
	sufficientStyle: ButtonStyle;
	enabledWhenInsufficient?: boolean;
};

function createCurrencyButtonFromPacket(config: CurrencyButtonConfig, lng: Language): ButtonBuilder | null {
	if (!config.resource) {
		return null;
	}
	return createCurrencyButton({
		customId: config.customId,
		hasEnough: config.resource.canAfford,
		sufficientLabel: i18n.t(config.sufficientLabelKey, { lng }),
		insufficientLabel: i18n.t(config.insufficientLabelKey, { lng }),
		emoji: config.emoji,
		sufficientStyle: config.sufficientStyle,
		enabledWhenInsufficient: config.enabledWhenInsufficient
	});
}

const TRAVEL_CURRENCY_BUTTONS: ((packet: CommandReportTravelSummaryRes) => CurrencyButtonConfig)[] = [
	(packet): CurrencyButtonConfig => ({
		resource: packet.tokens && {
			canAfford: packet.tokens.canAfford
		},
		customId: TRAVEL_BUTTON_IDS.USE_TOKENS,
		sufficientLabelKey: "commands:report.useTokensButton",
		insufficientLabelKey: "commands:report.tokenMerchantButton",
		emoji: CrowniclesIcons.unitValues.token,
		sufficientStyle: ButtonStyle.Primary,
		enabledWhenInsufficient: true
	})
];

/**
 * The « Se soigner » button, opening the sheet of the affection with where to find each remedy
 */
function createHealButton(lng: Language): ButtonBuilder {
	return new ButtonBuilder()
		.setCustomId(TRAVEL_BUTTON_IDS.HEAL)
		.setLabel(i18n.t("commands:report.healButton", { lng }))
		.setEmoji(CrowniclesIcons.affectionSheet.heal)
		.setStyle(ButtonStyle.Secondary);
}

/**
 * The buttons leaving the activity before its end: wake up, set off again (disabled when the health is too low)
 */
function createActivityExitButtons(packet: CommandReportTravelSummaryRes, lng: Language): ButtonBuilder[] {
	const buttons: ButtonBuilder[] = [];
	if (packet.wakeUp) {
		buttons.push(new ButtonBuilder()
			.setCustomId(TRAVEL_BUTTON_IDS.WAKE_UP)
			.setLabel(i18n.t("commands:report.wakeUpButton", { lng }))
			.setEmoji(CrowniclesIcons.effects.tired)
			.setStyle(ButtonStyle.Secondary));
	}
	if (packet.setOff) {
		buttons.push(new ButtonBuilder()
			.setCustomId(TRAVEL_BUTTON_IDS.SET_OFF)
			.setLabel(packet.setOff.canSetOff
				? i18n.t("commands:report.setOffButton", {
					lng,
					health: packet.setOff.healthCost
				})
				: i18n.t("commands:report.setOffButtonTooWeak", { lng }))
			.setEmoji(CrowniclesIcons.effects.slow)
			.setStyle(ButtonStyle.Secondary)
			.setDisabled(!packet.setOff.canSetOff));
	}
	return buttons;
}

function buildTravelActionRow(packet: CommandReportTravelSummaryRes, lng: Language): ActionRowBuilder<ButtonBuilder> | null {
	const row = new ActionRowBuilder<ButtonBuilder>();
	for (const buildConfig of TRAVEL_CURRENCY_BUTTONS) {
		const button = createCurrencyButtonFromPacket(buildConfig(packet), lng);
		if (button) {
			row.addComponents(button);
		}
	}
	row.addComponents(...createActivityExitButtons(packet, lng));
	if (packet.affectionSheet) {
		row.addComponents(createHealButton(lng));
	}
	return row.components.length > 0 ? row : null;
}

function hasInteractiveButton(packet: CommandReportTravelSummaryRes): boolean {
	// The token button is always interactive: advance when affordable, otherwise open the merchant
	return [
		packet.tokens,
		packet.affectionSheet,
		packet.wakeUp,
		packet.setOff?.canSetOff
	].some(Boolean);
}

/**
 * « Se soigner »: the sheet of the affection, with where to find each of its remedies from where the player is. It only
 * informs, so the other buttons of the report stay usable
 */
async function showHealSheet(buttonInteraction: ButtonInteraction, packet: CommandReportTravelSummaryRes, lng: Language): Promise<void> {
	if (!packet.affectionSheet) {
		return;
	}
	await buttonInteraction.reply({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:report.healTitle", {
					lng,
					pseudo: escapeUsername(buttonInteraction.user.displayName)
				}), buttonInteraction.user)
				.setDescription(formatAffectionSheet(packet.affectionSheet, lng))
		],
		flags: MessageFlags.Ephemeral
	});
}

/**
 * Briefly reply to the click with a loading message. It is only cosmetic: a click that expired before being acknowledged
 * cannot be answered, and its action must still be sent to Core
 */
async function showTravelActionLoading(buttonInteraction: ButtonInteraction, content: string): Promise<void> {
	try {
		const loadingMessage = await buttonInteraction.followUp({
			content,
			ephemeral: false
		});
		await loadingMessage.delete().catch(() => null);
	}
	catch {
		// The click expired: Core's answer is displayed through the command interaction
	}
}

function isTravelRequestButtonId(customId: string): customId is TravelRequestButtonId {
	return Object.keys(TRAVEL_BUTTON_REQUESTS).includes(customId);
}

async function handleTravelButtonInteraction(
	buttonInteraction: ButtonInteraction,
	context: PacketContext,
	lng: Language
): Promise<void> {
	if (!isTravelRequestButtonId(buttonInteraction.customId)) {
		return;
	}
	await showTravelActionLoading(buttonInteraction, i18n.t("commands:report.useTokensLoading", { lng }));

	PacketUtils.sendPacketToBackend(context, TRAVEL_BUTTON_REQUESTS[buttonInteraction.customId]());
}

function setupTravelButtonCollector(
	msg: Message,
	row: ActionRowBuilder<ButtonBuilder>,
	travel: {
		packet: CommandReportTravelSummaryRes;
		context: PacketContext;
		lng: Language;
	}
): void {
	const {
		packet, context, lng
	} = travel;
	const buttonCollector = msg.createMessageComponentCollector({
		time: Constants.MESSAGES.COLLECTOR_TIME
	});

	buttonCollector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}
		if (buttonInteraction.customId === TRAVEL_BUTTON_IDS.HEAL) {
			await showHealSheet(buttonInteraction, packet, lng);
			return;
		}

		row.components.forEach(button => button.setDisabled(true));
		await DiscordCollectorUtils.updateComponentMessage(buttonInteraction, { components: [row] });

		await handleTravelButtonInteraction(buttonInteraction, context, lng);
		buttonCollector.stop();
	});

	buttonCollector.on("end", async () => {
		row.components.forEach(button => button.setDisabled(true));
		await msg.edit({ components: [row] }).catch(() => null);
	});
}

export async function reportTravelSummary(packet: CommandReportTravelSummaryRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const now = Date.now();
	const travelEmbed = new CrowniclesEmbed();
	travelEmbed.formatAuthor(i18n.t("commands:report.travelPathTitle", { lng }), interaction.user);

	/*
	 * When the player is in a city and currently altered,
	 * hide the travel path / start-end / energy / points blocks and keep the alteration message plus the usual report extras.
	 */
	const isStuckInCityWithEffect = packet.isInCity && isCurrentlyInEffect(packet, now);
	const fieldsArguments = {
		packet,
		lng,
		travelEmbed
	};

	if (!isStuckInCityWithEffect) {
		travelEmbed.setDescription(generateTravelPathString(packet, now));
		manageEndPathDescriptions(fieldsArguments);
	}
	manageMainSummaryText(fieldsArguments, await DisplayUtils.getEscapedUsername(context.keycloakId!, lng), now);
	addActivityExitsField(fieldsArguments);
	addAffectionField(fieldsArguments, now);
	if (!isStuckInCityWithEffect) {
		addEnergyAndPointsFields(travelEmbed, packet, lng);
	}
	addDeathThreatFields(travelEmbed, packet, lng);
	addAdviceField(travelEmbed, packet, lng);

	const row = buildTravelActionRow(packet, lng);

	if (!row) {
		await interaction.editReply({ embeds: [travelEmbed] });
		return;
	}

	const msg = await interaction.editReply({
		embeds: [travelEmbed],
		components: [row]
	});

	if (hasInteractiveButton(packet) && msg) {
		setupTravelButtonCollector(msg, row, {
			packet, context, lng
		});
	}
}
