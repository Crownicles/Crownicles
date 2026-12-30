import { CrowniclesCachedMessage } from "./CrowniclesCachedMessage";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesEmbed } from "./CrowniclesEmbed";
import i18n from "../translations/i18n";
import { CommandFightStatusPacket } from "../../../Lib/src/packets/fights/FightStatusPacket";
import { DisplayUtils } from "../utils/DisplayUtils";
import { Language } from "../../../Lib/src/Language";
import {
	FIGHT_BACKGROUND_STATS, FightBackgroundStat
} from "../../../Lib/src/types/FightAffection";

type StatusFighter = CommandFightStatusPacket["activeFighter"];

/**
 * The stats of a fighter in the summary of a turn, those its affection modifies followed by the emoji of the affection
 * @param fighter
 * @param lng
 */
function formatFighterStats(fighter: StatusFighter, lng: Language): string {
	const { affectedStats } = fighter;
	const affectionMarks = Object.fromEntries(FIGHT_BACKGROUND_STATS.map((stat: FightBackgroundStat) => [
		`${stat}Affection`,
		affectedStats?.stats.includes(stat)
			? i18n.t("commands:fight.summarize.affectedStat", {
				lng,
				affectionId: affectedStats.affectionId
			})
			: ""
	]));
	return i18n.t("commands:fight.summarize.stats", {
		lng,
		...fighter.stats,
		...affectionMarks
	});
}

/**
 * The state a fighter is in and what it does to it, in its own titled block under its stats like the pet in the intro
 * @param fighter
 * @param pseudo
 * @param lng
 */
function formatFighterAlteration({ alteration }: StatusFighter, pseudo: string | undefined, lng: Language): string {
	return alteration
		? i18n.t("commands:fight.summarize.alteration", {
			lng, alteration, pseudo
		})
		: "";
}

export class CrowniclesFightStatusCachedMessage extends CrowniclesCachedMessage<CommandFightStatusPacket> {
	private usernamesCache?: Map<string, string>;

	readonly duration = 30;

	get type(): string {
		return "fightStatus";
	}

	updateMessage = async (packet: CommandFightStatusPacket, context: PacketContext): Promise<null> => {
		const lng = DiscordCache.getInteraction(context.discord!.interaction)?.userLanguage ?? context.discord!.language;
		if (!this.usernamesCache) {
			this.usernamesCache = new Map<string, string>();
			if (packet.activeFighter.keycloakId) {
				this.usernamesCache.set(packet.activeFighter.keycloakId, await DisplayUtils.getEscapedUsername(packet.activeFighter.keycloakId, lng));
			}
			if (packet.defendingFighter.keycloakId) {
				this.usernamesCache.set(packet.defendingFighter.keycloakId, await DisplayUtils.getEscapedUsername(packet.defendingFighter.keycloakId, lng));
			}
		}
		const attackerUsername = packet.activeFighter.keycloakId ? this.usernamesCache.get(packet.activeFighter.keycloakId) : i18n.t(`models:monsters.${packet.activeFighter.monsterId}.name`, { lng });
		const defenderUsername = packet.defendingFighter.keycloakId ? this.usernamesCache.get(packet.defendingFighter.keycloakId) : i18n.t(`models:monsters.${packet.defendingFighter.monsterId}.name`, { lng });
		const keyProlongation = packet.numberOfTurn > packet.maxNumberOfTurn ? "prolongation" : "noProlongation";

		const summarySegments = [
			i18n.t("commands:fight.summarize.intro.start", {
				lng,
				state: i18n.t(`commands:fight.summarize.intro.${keyProlongation}`, {
					lng,
					currentTurn: packet.numberOfTurn,
					maxTurn: packet.maxNumberOfTurn
				})
			}),
			i18n.t("commands:fight.summarize.attacker", {
				lng,
				pseudo: attackerUsername
			}),
			formatFighterStats(packet.activeFighter, lng),
			formatFighterAlteration(packet.activeFighter, attackerUsername, lng),
			i18n.t("commands:fight.summarize.defender", {
				lng,
				pseudo: defenderUsername
			}),
			formatFighterStats(packet.defendingFighter, lng),
			formatFighterAlteration(packet.defendingFighter, defenderUsername, lng)
		];

		const embed = new CrowniclesEmbed()
			.setTitle(i18n.t("commands:fight.summarize.title", { lng }))
			.setDescription(summarySegments.join(""));

		await this.post({ embeds: [embed] });
		return null;
	};
}
