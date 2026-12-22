import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorArenaVeteranDuelData, ReactionCollectorArenaVeteranDuelPacket
} from "../../../Lib/src/packets/interaction/ReactionCollectorArenaVeteranDuel";
import { Language } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { VeilTalismanConstants } from "../../../Lib/src/constants/VeilTalismanConstants";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import i18n from "../translations/i18n";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import {
	FIGHT_AFFECTION_PERSPECTIVES, formatFighterAffection
} from "../utils/FightAffectionDisplayUtils";
import { StringUtils } from "../utils/StringUtils";

/**
 * The rival is introduced only once, and only sets his condition to a player who is not wounded yet
 */
function getDuelStory({
	rivalIntroduced, alreadyWounded
}: ReactionCollectorArenaVeteranDuelData, lng: Language): string {
	if (rivalIntroduced) {
		return StringUtils.getRandomTranslation(`smallEvents:arenaVeteran.duel.${alreadyWounded ? "wounded.rematch" : "rematch"}`, lng);
	}
	return i18n.t(alreadyWounded ? "smallEvents:arenaVeteran.duel.wounded.introduction" : "smallEvents:arenaVeteran.steps.duel", { lng });
}

export async function arenaVeteranDuelCollector(context: PacketContext, packet: ReactionCollectorArenaVeteranDuelPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = context.discord ? DiscordCache.getInteraction(context.discord.interaction) : null;
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;
	const {
		monsterId, monsterLevel, energy, affection
	} = packet.data.data;
	const embed = new CrowniclesSmallEventEmbed(
		VeilTalismanConstants.SMALL_EVENT_NAME,
		StringUtils.joinParagraphs([
			getDuelStory(packet.data.data, lng),
			i18n.t("smallEvents:arenaVeteran.duel.offer", {
				lng,
				monsterId,
				level: monsterLevel,
				energy: energy.current,
				energyMax: energy.max,
				affection: formatFighterAffection(affection, FIGHT_AFFECTION_PERSPECTIVES.SELF, lng)
			})
		]),
		interaction.user,
		lng
	);
	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
		emojis: {
			accept: CrowniclesIcons.pveFights.startFight,
			refuse: CrowniclesIcons.pveFights.waitABit
		}
	});
}
