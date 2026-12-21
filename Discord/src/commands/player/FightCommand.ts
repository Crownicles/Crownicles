import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import i18n from "../../translations/i18n";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	baseMoney, withMoneyBlessing
} from "../../utils/MoneyDisplayUtils";
import { ICommand } from "../ICommand";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { PacketUtils } from "../../utils/PacketUtils";
import { CommandFightPacketReq } from "../../../../Lib/src/packets/commands/CommandFightPacket";
import {
	ReactionCollectorFightData, ReactionCollectorFightPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorFight";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { Language } from "../../../../Lib/src/Language";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { keycloakConfig } from "../../bot/CrowniclesShard";
import { CrowniclesFightStatusCachedMessage } from "../../messages/CrowniclesFightStatusCachedMessage";
import { CrowniclesCachedMessages } from "../../messages/CrowniclesCachedMessage";
import { CommandFightIntroduceFightersPacket } from "../../../../Lib/src/packets/fights/FightIntroductionPacket";
import { CommandFightStatusPacket } from "../../../../Lib/src/packets/fights/FightStatusPacket";
import { CommandFightHistoryItemPacket } from "../../../../Lib/src/packets/fights/FightHistoryItemPacket";
import { CrowniclesHistoryCachedMessage } from "../../messages/CrowniclesHistoryCachedMessage";
import { CrowniclesActionChooseCachedMessage } from "../../messages/CrowniclesActionChooseCachedMessage";
import { CommandFightEndOfFightPacket } from "../../../../Lib/src/packets/fights/EndOfFightPacket";
import {
	asMilliseconds, millisecondsToMinutes, msDiff, nowMs
} from "../../../../Lib/src/utils/TimeUtils";
import { FightRewardPacket } from "../../../../Lib/src/packets/fights/FightRewardPacket";
import { KingGuardFightRewardPacket } from "../../../../Lib/src/packets/fights/KingGuardFightRewardPacket";
import {
	resolveKeycloakPlayerName
} from "../../utils/KeycloakPlayerUtils";
import { KingGuardUtils } from "../../utils/KingGuardUtils";
import { KingGuardIdentity } from "../../../../Lib/src/utils/KingGuardIdentity";
import { StringUtils } from "../../utils/StringUtils";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { AIFightActionChoosePacket } from "../../../../Lib/src/packets/fights/AIFightActionChoosePacket";
import { OwnedPet } from "../../../../Lib/src/types/OwnedPet";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { escapeUsername } from "../../../../Lib/src/utils/StringUtils";
import { CommandFightCancelPacketReq } from "../../../../Lib/src/packets/commands/CommandFightCancelPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { DiscordConstants } from "../../DiscordConstants";
import { PetUtils } from "../../utils/PetUtils";
import { SexTypeShort } from "../../../../Lib/src/constants/StringConstants";
import { getSexContext } from "../pet/expedition/ExpeditionDisplayUtils";
import { ReactionCollectorFightChooseActionPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorFightChooseAction";
import { deferFightInteraction } from "./FightInteractionUtils";
import {
	FIGHT_AFFECTION_PERSPECTIVES, formatFighterAffection
} from "../../utils/FightAffectionDisplayUtils";
import { FighterAffectionEffects } from "../../../../Lib/src/types/FightAffection";

const buggedFights = new Set<string>();

type FightConfirmationSubTextKey = "common" | "rare";

export function buildFightConfirmationDescription(
	lng: Language,
	pseudo: string,
	data: ReactionCollectorFightData,
	subTextKey: FightConfirmationSubTextKey
): string {
	return StringUtils.joinParagraphs([
		buildFightConfirmationStats(lng, pseudo, data, subTextKey),
		data.affection && i18n.t("commands:fight.affectionWarning", {
			lng,
			affection: formatFighterAffection(data.affection, FIGHT_AFFECTION_PERSPECTIVES.SELF, lng)
		})
	]);
}

function buildFightConfirmationStats(
	lng: Language,
	pseudo: string,
	data: ReactionCollectorFightData,
	subTextKey: FightConfirmationSubTextKey
): string {
	return i18n.t("commands:fight.confirmDesc", {
		lng,
		pseudo,
		confirmSubText: i18n.t(`commands:fight.confirmSubTexts.${subTextKey}`, { lng }),
		glory: data.playerStats.fightRanking.glory,
		className: i18n.t("commands:fight:information.class", {
			lng,
			id: data.playerStats.classId
		}),
		pet: data.playerStats.pet?.petTypeId
			? i18n.t(data.playerStats.pet.isOnExpedition ? "commands:fight.petOnExpedition" : "commands:fight.pet", {
				lng,
				petInfo: PetUtils.petToShortString(lng, data.playerStats.pet.petNickname, data.playerStats.pet.petTypeId, data.playerStats.pet.petSex)
			})
			: "",
		stats: i18n.t("commands:fight:information.stats", {
			lng,
			baseBreath: data.playerStats.breath.base,
			breathRegen: data.playerStats.breath.regen,
			cumulativeAttack: data.playerStats.attack,
			cumulativeDefense: data.playerStats.defense,
			cumulativeHealth: data.playerStats.energy.value,
			cumulativeSpeed: data.playerStats.speed,
			cumulativeMaxHealth: data.playerStats.energy.max,
			maxBreath: data.playerStats.breath.max
		})
	});
}

/**
 * Mark a fight as bugged and request cancellation from the backend
 * @param context - Packet context
 * @param fightId - The identifier of the bugged fight
 */
function fightBugged(context: PacketContext, fightId: string): void {
	buggedFights.add(fightId);
	PacketUtils.sendPacketToBackend(context, makePacket(CommandFightCancelPacketReq, {
		fightId
	}));
	CrowniclesLogger.error("Fight bugged, cancelling fight");
}

/**
 * Create the fight acceptance/refusal collector for initiating a fight
 * @param context - Packet context
 * @param packet - Reaction collector creation packet
 * @returns The collector instance or null if creation failed
 */
export async function createFightCollector(context: PacketContext, packet: ReactionCollectorFightPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	await deferFightInteraction(interaction);
	const lng = interaction.userLanguage;
	const data = packet.data.data;
	const subTextKey = RandomUtils.crowniclesRandom.bool(FightConstants.RARE_SUB_TEXT_INTRO) ? "rare" : "common";
	const embed = new CrowniclesEmbed().formatAuthor(i18n.t("commands:fight.title", {
		lng,
		pseudo: escapeUsername(interaction.user.displayName)
	}), interaction.user)
		.setDescription(buildFightConfirmationDescription(
			lng,
			escapeUsername(interaction.user.displayName),
			data,
			subTextKey
		));

	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
		emojis: {
			accept: CrowniclesIcons.fightCommand.accept,
			refuse: CrowniclesIcons.fightCommand.refuse
		}
	});
}

/**
 * Handle the player refusing to start a fight
 * @param context - Packet context
 */
export async function handleCommandFightRefusePacketRes(context: PacketContext): Promise<void> {
	const originalInteraction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!originalInteraction) {
		return;
	}
	const lng = originalInteraction.userLanguage;
	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesEmbed().formatAuthor(i18n.t("commands:fight.canceledTitle", {
				lng,
				pseudo: escapeUsername(originalInteraction.user.displayName)
			}), originalInteraction.user)
				.setDescription(
					i18n.t("commands:fight.canceledDesc", {
						lng
					})
				)
				.setErrorColor()
		]
	});
}

/**
 * What the intro of the fight shows of a fighter
 */
type FightProfile = {
	fighterName: string;

	// Ids and breath costs of the fight actions of the fighter
	fightActions: Array<[string, number]>;

	// Number of fight actions of the opponent, to keep both columns aligned
	opponentFightActionsCount: number;

	pet?: OwnedPet;

	// What the affection of the fighter does in the fight
	affection?: FighterAffectionEffects;
};

/**
 * Add the fight action field to the intro embed of the fight for one fighter, with its pet and its affection
 * @param introEmbed - Embed of the fight intro
 * @param lng
 * @param profile
 */
function addFightProfileFor(introEmbed: CrowniclesEmbed, lng: Language, profile: FightProfile): void {
	const {
		fighterName, fightActions, opponentFightActionsCount, pet, affection
	} = profile;
	let fightActionsDisplay = fightActions.map(([actionId, breathCost]) => i18n.t("commands:fight.fightActionNameDisplay", {
		lng,
		fightActionEmote: CrowniclesIcons.fightActions[actionId],
		fightActionName: i18n.t(`models:fight_actions.${actionId}.name`, {
			lng,
			count: 1
		}),
		breathCost
	}))
		.join("\n");

	// Add a new line to make the display aligned with the opponent
	if (opponentFightActionsCount - fightActions.length > 0) {
		fightActionsDisplay += "\n".repeat(opponentFightActionsCount - fightActions.length);
	}

	const petDisplay = pet
		? `\n\n${i18n.t("commands:fight.petOf", {
			lng,
			pseudo: fighterName
		})}\n${DisplayUtils.getOwnedPetInlineDisplay(pet, lng)}`
		: "";

	const affectionDisplay = affection
		? i18n.t("commands:fight.affectionOf", {
			lng,
			pseudo: fighterName,
			affection: formatFighterAffection(affection, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, lng)
		})
		: "";

	introEmbed.addFields({
		name: DiscordConstants.EMPTY_MESSAGE,
		value: `${i18n.t("commands:fight.actionsOf", {
			lng,
			pseudo: fighterName
		})}\n${fightActionsDisplay}${petDisplay}${affectionDisplay}`,
		inline: true
	});
}

/**
 * Send the fight intro message that introduces the fighters
 * @param context
 * @param packet
 */
/**
 * Resolve the display name of the fight opponent (player, monster or fallback).
 * @param packet
 * @param lng
 */
async function resolveOpponentDisplayName(packet: CommandFightIntroduceFightersPacket, lng: Language): Promise<string> {
	const guardId = KingGuardIdentity.getGuardId(packet.fightOpponentKeycloakId);
	if (guardId !== null) {
		return KingGuardUtils.getDisplayName(guardId, lng);
	}
	if (packet.fightOpponentKeycloakId) {
		const getUser = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, packet.fightOpponentKeycloakId);
		if (getUser && !getUser.isError) {
			return getUser.payload.user.attributes.gameUsername[0];
		}
	}
	if (packet.fightOpponentMonsterId) {
		return i18n.t(`models:monsters.${packet.fightOpponentMonsterId}.name`, { lng });
	}

	// Fallback for test players or unknown opponents
	return packet.fightOpponentKeycloakId ?? "???";
}

function getFightIntroTitleKey(packet: CommandFightIntroduceFightersPacket): string {
	return packet.friendly ? "commands:fight.friendlyFightIntroTitle" : "commands:fight.fightIntroTitle";
}

async function buildFightIntroEmbed(interaction: CrowniclesInteraction, packet: CommandFightIntroduceFightersPacket): Promise<CrowniclesEmbed> {
	const lng = interaction.userLanguage;
	const initiatorName = escapeUsername(interaction.user.displayName);
	const opponentName = escapeUsername(await resolveOpponentDisplayName(packet, lng));
	const embed = new CrowniclesEmbed().formatAuthor(i18n.t(getFightIntroTitleKey(packet), {
		lng,
		fightInitiator: initiatorName,
		opponent: opponentName,
		levelCap: packet.levelCap
	}), interaction.user);

	addFightProfileFor(embed, lng, {
		fighterName: initiatorName,
		fightActions: packet.fightInitiatorActions,
		opponentFightActionsCount: packet.fightOpponentActions.length,
		pet: packet.fightInitiatorPet,
		affection: packet.fightInitiatorAffection
	});
	addFightProfileFor(embed, lng, {
		fighterName: opponentName,
		fightActions: packet.fightOpponentActions,
		opponentFightActionsCount: packet.fightInitiatorActions.length,
		pet: packet.fightOpponentPet,
		affection: packet.fightOpponentAffection
	});
	return embed;
}

/**
 * Show the fight intro in place of the confirmation, or of the deferred command for friendly fights which have none.
 * A fight started without confirmation nor deferred command (test commands) gets the intro as a new message
 */
async function displayFightIntro(context: PacketContext, interaction: CrowniclesInteraction, packet: CommandFightIntroduceFightersPacket): Promise<void> {
	const embed = await buildFightIntroEmbed(interaction, packet);
	if (context.discord?.buttonInteraction) {
		await MessagesUtils.editClickReply(context, { embeds: [embed] });
	}
	else if (packet.friendly) {
		await interaction.editReply({ embeds: [embed] });
	}
	else {
		await interaction.channel.send({ embeds: [embed] });
	}
}

export async function handleCommandFightIntroduceFightersRes(context: PacketContext, packet: CommandFightIntroduceFightersPacket): Promise<void> {
	if (buggedFights.has(packet.fightId)) {
		return;
	}

	try {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
		await displayFightIntro(context, interaction, packet);
		await CrowniclesCachedMessages.getOrCreate(interaction.id, CrowniclesHistoryCachedMessage)
			.post({ content: DiscordConstants.EMPTY_MESSAGE }, context.discord?.channel);
		await CrowniclesCachedMessages.getOrCreate(interaction.id, CrowniclesFightStatusCachedMessage)
			.post({ content: DiscordConstants.EMPTY_MESSAGE }, context.discord?.channel);
		await CrowniclesCachedMessages.getOrCreate(interaction.id, CrowniclesActionChooseCachedMessage)
			.post({ content: DiscordConstants.EMPTY_MESSAGE }, context.discord?.channel);
	}
	catch (e) {
		CrowniclesLogger.errorWithObj("Fight introduction failed", e);
		fightBugged(context, packet.fightId);
	}
}

/**
 * Update the fight status message with the current statuses of the fighters
 * @param context
 * @param packet
 */
export async function handleCommandFightUpdateStatusRes(context: PacketContext, packet: CommandFightStatusPacket): Promise<void> {
	if (buggedFights.has(packet.fightId) || !context.discord?.interaction) {
		return;
	}

	try {
		await CrowniclesCachedMessages.getOrCreate(context.discord.interaction, CrowniclesFightStatusCachedMessage)
			.update(packet, context);
	}
	catch (e) {
		CrowniclesLogger.errorWithObj("Fight status update failed", e);
		fightBugged(context, packet.fightId);
	}
}

/**
 * Update the fight history with the last action
 * @param context
 * @param packet
 */
export async function handleCommandFightHistoryItemRes(context: PacketContext, packet: CommandFightHistoryItemPacket): Promise<void> {
	if (buggedFights.has(packet.fightId) || !context.discord?.interaction) {
		return;
	}

	try {
		await CrowniclesCachedMessages.getOrCreate(context.discord.interaction, CrowniclesHistoryCachedMessage)
			.update(packet, context);
	}
	catch (e) {
		CrowniclesLogger.errorWithObj("Fight history update failed", e);
		fightBugged(context, packet.fightId);
	}
}


export async function handleCommandFightAIFightActionChoose(context: PacketContext, packet: AIFightActionChoosePacket): Promise<void> {
	if (buggedFights.has(packet.fightId) || !context.discord?.interaction) {
		return;
	}

	try {
		const lng = DiscordCache.getInteraction(context.discord!.interaction)?.userLanguage ?? context.discord!.language;
		await CrowniclesCachedMessages.getOrCreate(context.discord.interaction, CrowniclesActionChooseCachedMessage)
			.post({ embeds: [new CrowniclesEmbed().setDescription(i18n.t("commands:fight.actions.aiChoose", { lng }))] }, context.discord.channel);
		await new Promise(f => setTimeout(f, packet.ms));
	}
	catch (e) {
		CrowniclesLogger.errorWithObj("Fight AI action choose failed", e);
		fightBugged(context, packet.fightId);
	}
}

/**
 * Handle the choice of an action in a fight
 * @param packet
 * @param context
 */
export async function handleCommandFightActionChoose(context: PacketContext, packet: ReactionCollectorFightChooseActionPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const data = packet.data.data;

	if (buggedFights.has(data.fightId) || !context.discord?.interaction) {
		return null;
	}

	try {
		return await CrowniclesCachedMessages.getOrCreate(context.discord.interaction, CrowniclesActionChooseCachedMessage)
			.update(packet, context);
	}
	catch (e) {
		CrowniclesLogger.errorWithObj("Fight action choose failed", e);
		fightBugged(context, data.fightId);
		return null;
	}
}

/**
 * Title of the end of fight message, depending on whether the fight ended in a draw
 */
function buildEndOfFightTitle(packet: CommandFightEndOfFightPacket, lng: Language, winnerName: string, looserName: string): string {
	return packet.draw
		? i18n.t("commands:fight.end.draw", {
			lng,
			player1: winnerName,
			player2: looserName
		})
		: i18n.t("commands:fight.end.win", {
			lng,
			winner: winnerName,
			loser: looserName
		});
}

/**
 * Description of the end of fight message: game statistics, then the statistics of both fighters
 */
function buildEndOfFightDescription(params: {
	packet: CommandFightEndOfFightPacket;
	lng: Language;
	winnerName: string;
	looserName: string;
	startTimestamp: number;
}): string {
	const {
		packet, lng
	} = params;
	const gameStats = i18n.t(packet.turns > packet.maxTurns ? "commands:fight.end.gameStatsProlongation" : "commands:fight.end.gameStats", {
		lng,
		turn: packet.turns,
		maxTurn: packet.maxTurns,
		time: i18n.formatDuration(millisecondsToMinutes(msDiff(nowMs(), asMilliseconds(params.startTimestamp))), lng)
	});
	const fighterStats = [
		{
			name: params.winnerName,
			stats: packet.winner
		},
		{
			name: params.looserName,
			stats: packet.looser
		}
	].map(fighter => i18n.t("commands:fight.end.fighterStats", {
		lng,
		pseudo: fighter.name,
		energy: fighter.stats.finalEnergy,
		maxEnergy: fighter.stats.maxEnergy
	}));
	return gameStats + fighterStats.join("");
}

/**
 * Handle the end of a fight
 * @param context
 * @param packet
 */
export async function handleEndOfFight(context: PacketContext, packet: CommandFightEndOfFightPacket): Promise<void> {
	if (!context.discord?.interaction) {
		return;
	}

	// Erase all cached messages
	CrowniclesCachedMessages.removeAllFromMessageId(context.discord.interaction, cachedMessage => {
		if (!(cachedMessage instanceof CrowniclesHistoryCachedMessage)) {
			cachedMessage.delete()
				.then();
		}
	});

	const interaction = DiscordCache.getInteraction(context.discord.interaction)!;
	const lng = interaction.userLanguage;

	// Get names of fighters
	const getDisplayName = async (keycloakId?: string, monsterId?: string): Promise<string> => {
		if (keycloakId) {
			return await resolveKeycloakPlayerName(keycloakId, lng);
		}
		return i18n.t(`models:monsters.${monsterId}.name`, { lng });
	};

	const winnerName = await getDisplayName(packet.winner.keycloakId, packet.winner.monsterId);
	const looserName = await getDisplayName(packet.looser.keycloakId, packet.looser.monsterId);

	const embed = new CrowniclesEmbed()
		.setTitle(buildEndOfFightTitle(packet, lng, winnerName, looserName))
		.setDescription(buildEndOfFightDescription({
			packet, lng, winnerName, looserName, startTimestamp: interaction.createdTimestamp
		}));

	const message = await interaction.channel?.send({ embeds: [embed] });
	await message?.react(CrowniclesIcons.fightCommand.handshake);
}

/**
 * Generate the fight reward field displaying money and points earned during the fight if needed
 * @param embed
 * @param packet
 * @param lng
 * @param player1Username
 */
function generateFightRewardField(embed: CrowniclesEmbed, packet: Pick<FightRewardPacket, "money" | "moneyBlessingBonus" | "points">, lng: Language, player1Username: string): void {
	// Ne pas afficher le field si aucune récompense n'a été gagnée
	if (packet.money <= 0 && packet.points <= 0) {
		return;
	}

	embed.addFields({
		name: i18n.t("commands:fight.fightReward.scoreAndMoneyField", { lng }),
		value: [
			packet.money > 0
				? withMoneyBlessing(i18n.t("commands:fight.fightReward.money", {
					lng,
					player: player1Username,
					count: baseMoney(packet.money, packet.moneyBlessingBonus)
				}), packet.moneyBlessingBonus, lng)
				: "",
			packet.points > 0
				? i18n.t("commands:fight.fightReward.points", {
					lng,
					player: player1Username,
					count: packet.points
				})
				: ""
		].filter(Boolean)
			.join("\n"),
		inline: false
	});
}

/**
 * Generate the pet love change field
 * @param embed
 * @param packet
 * @param lng
 * @param player1Username
 */
function generatePetLoveChangeField(embed: CrowniclesEmbed, packet: Pick<FightRewardPacket, "petLoveChange">, lng: Language, player1Username: string): void {
	if (packet.petLoveChange && packet.petLoveChange.loveChange > 0) {
		const petDisplay = PetUtils.petToShortString(lng, packet.petLoveChange.petNickname ?? undefined, packet.petLoveChange.petId, packet.petLoveChange.petSex as SexTypeShort);
		embed.addFields({
			name: i18n.t("commands:fight.fightReward.petLoveField", { lng }),
			value: StringUtils.getRandomTranslation(`commands:fight.petReactions.${packet.petLoveChange.reactionType}`, lng, {
				player: player1Username,
				pet: petDisplay
			}),
			inline: false
		});
	}
}

/**
 * Generate the glory changes field displaying glory changes for both players (glory won or lost)
 * @param embed
 * @param packet
 * @param lng
 * @param player1Username
 * @param player2Username
 */
function generateGloryChangesField(embed: CrowniclesEmbed, packet: FightRewardPacket, lng: Language, player1Username: string, player2Username: string): void {
	embed.addFields({
		name: i18n.t("commands:fight.fightReward.gloryField", { lng }),
		value: [
			...[
				{
					player: player1Username,
					change: packet.player1.newGlory - packet.player1.oldGlory
				},
				{
					player: player2Username,
					change: packet.player2.newGlory - packet.player2.oldGlory
				}
			].map(({
				player,
				change
			}) =>
				i18n.t(`commands:fight.fightReward.glory${change >= 0 ? "Positive" : "Negative"}`, {
					lng,
					count: Math.abs(change),
					player
				}))
		].join(""),
		inline: false
	});
}

/**
 * Display league changes if needed
 * @param embed
 * @param packet
 * @param lng
 * @param player1Username
 * @param player2Username
 */
function displayLeagueChangesIfNeeded(embed: CrowniclesEmbed, packet: FightRewardPacket, lng: Language, player1Username: string, player2Username: string): void {
	const leagueChangeValue = [
		...packet.player1.newLeagueId !== packet.player1.oldLeagueId
			? [
				i18n.t(`commands:fight.fightReward.leagueChange${packet.player1.newLeagueId > packet.player1.oldLeagueId ? "Up" : "Down"}`, {
					lng,
					player: player1Username,
					oldLeagueEmoji: CrowniclesIcons.leagues[packet.player1.oldLeagueId],
					newLeagueEmoji: CrowniclesIcons.leagues[packet.player1.newLeagueId],
					oldLeague: i18n.t(`models:leagues.${packet.player1.oldLeagueId}`, { lng }),
					newLeague: i18n.t(`models:leagues.${packet.player1.newLeagueId}`, { lng })
				})
			]
			: [],
		...packet.player2.newLeagueId !== packet.player2.oldLeagueId
			? [
				i18n.t(`commands:fight.fightReward.leagueChange${packet.player2.newLeagueId > packet.player2.oldLeagueId ? "Up" : "Down"}`, {
					lng,
					player: player2Username,
					oldLeagueEmoji: CrowniclesIcons.leagues[packet.player2.oldLeagueId],
					newLeagueEmoji: CrowniclesIcons.leagues[packet.player2.newLeagueId],
					oldLeague: i18n.t(`models:leagues.${packet.player2.oldLeagueId}`, { lng }),
					newLeague: i18n.t(`models:leagues.${packet.player2.newLeagueId}`, { lng })
				})
			]
			: []
	];
	if (leagueChangeValue.length > 0) {
		embed.addFields({
			name: i18n.t("commands:fight.fightReward.leagueField", { lng }),
			value: leagueChangeValue.join("\n"),
			inline: false
		});
	}
}

/**
 * Generate a short sentence about the fight result
 * @param embed
 * @param packet
 * @param lng
 * @param player1Username
 * @param player2Username
 */
function generateFightRecapDescription(embed: CrowniclesEmbed, packet: FightRewardPacket, lng: Language, player1Username: string, player2Username: string): void {
	const gloryDifference = Math.abs(packet.player1.oldGlory - packet.player2.oldGlory);

	if (packet.draw) {
		embed.setDescription(StringUtils.getRandomTranslation("commands:fight.fightReward.draw", lng, {
			player1: player1Username,
			player2: player2Username
		}));
		return;
	}

	// Use the winnerKeycloakId from the packet to determine the winner
	const player1Won = packet.winnerKeycloakId === packet.player1.keycloakId;
	const fightResult = {
		winnerUsername: player1Won ? player1Username : player2Username,
		loserUsername: player1Won ? player2Username : player1Username,
		winnerOldGlory: player1Won ? packet.player1.oldGlory : packet.player2.oldGlory,
		loserOldGlory: player1Won ? packet.player2.oldGlory : packet.player1.oldGlory
	};

	// Determine the translation key based on glory difference
	const translationKey = gloryDifference < FightConstants.ELO.ELO_DIFFERENCE_FOR_SAME_ELO
		? "commands:fight.fightReward.sameElo"
		: fightResult.winnerOldGlory > fightResult.loserOldGlory
			? "commands:fight.fightReward.higherEloWins"
			: "commands:fight.fightReward.lowestEloWins";

	// sameElo uses player1/player2 keys, while higherEloWins/lowestEloWins use winner/loser keys
	const translationParams = gloryDifference < FightConstants.ELO.ELO_DIFFERENCE_FOR_SAME_ELO
		? {
			player1: player1Username, player2: player2Username
		}
		: {
			winner: fightResult.winnerUsername, loser: fightResult.loserUsername
		};

	embed.setDescription(StringUtils.getRandomTranslation(translationKey, lng, translationParams));
}

/**
 * Handle glory and league changes
 * @param context
 * @param packet
 */
export async function handleFightReward(context: PacketContext, packet: FightRewardPacket): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	// Get usernames for both players
	const player1Username = await resolveKeycloakPlayerName(packet.player1.keycloakId, lng);
	const player2Username = await resolveKeycloakPlayerName(packet.player2.keycloakId, lng);

	// Create an embed to show glory and league changes
	const embed = new CrowniclesEmbed()
		.setTitle(i18n.t("commands:fight.fightReward.title", {
			lng
		}));

	// Add fight reward description
	generateFightRewardField(embed, packet, lng, player1Username);

	// Add pet love change
	generatePetLoveChangeField(embed, packet, lng, player1Username);

	// Add glory changes
	generateGloryChangesField(embed, packet, lng, player1Username, player2Username);

	// Add league changes
	displayLeagueChangesIfNeeded(embed, packet, lng, player1Username, player2Username);

	// Generate a short sentence about the fight result
	generateFightRecapDescription(embed, packet, lng, player1Username, player2Username);

	await interaction.channel?.send({ embeds: [embed] });
}

/**
 * Display the rewards of a fight against a king guard, where no glory is at stake
 * @param context
 * @param packet
 */
export async function handleKingGuardFightReward(context: PacketContext, packet: KingGuardFightRewardPacket): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const playerUsername = escapeUsername(interaction.user.displayName);
	const result = packet.draw ? "draw" : packet.won ? "win" : "loss";

	const embed = new CrowniclesEmbed()
		.setTitle(i18n.t("commands:fight.fightReward.title", { lng }))
		.setDescription(i18n.t(`commands:fight.kingGuard.outcome.${result}`, {
			lng,
			player: playerUsername,
			guard: KingGuardUtils.getFirstName(packet.guard.id, lng),
			context: getSexContext(packet.guard.sex)
		}));
	generateFightRewardField(embed, packet, lng, playerUsername);
	generatePetLoveChangeField(embed, packet, lng, playerUsername);

	await interaction.channel?.send({ embeds: [embed] });
}

/**
 * Prepare the fight command packet for the requested player
 * @param interaction - The Discord interaction
 * @param user - The Keycloak user initiating the fight
 * @returns The fight packet or null if player preparation failed
 */
async function getPacket(interaction: CrowniclesInteraction, user: KeycloakUser): Promise<CommandFightPacketReq | null> {
	const player = await PacketUtils.prepareAskedPlayer(interaction, user);
	if (!player || !player.keycloakId) {
		return null;
	}
	await deferFightInteraction(interaction);
	return makePacket(CommandFightPacketReq, { playerKeycloakId: player.keycloakId });
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("fight"),
	getPacket,
	mainGuildCommand: false
};
