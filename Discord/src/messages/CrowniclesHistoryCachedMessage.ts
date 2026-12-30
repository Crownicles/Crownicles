import {
	CrowniclesCachedMessage, CrowniclesCachedMessages
} from "./CrowniclesCachedMessage";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import i18n from "../translations/i18n";
import { CommandFightHistoryItemPacket } from "../../../Lib/src/packets/fights/FightHistoryItemPacket";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { FightAlterationState } from "../../../Lib/src/types/FightAlterationResult";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { CrowniclesFightStatusCachedMessage } from "./CrowniclesFightStatusCachedMessage";
import { StringUtils } from "../utils/StringUtils";
import { CrowniclesActionChooseCachedMessage } from "./CrowniclesActionChooseCachedMessage";
import { PetAssistanceState } from "../../../Lib/src/types/PetAssistanceResult";
import { StringConstants } from "../../../Lib/src/constants/StringConstants";
import { DisplayUtils } from "../utils/DisplayUtils";
import { Language } from "../../../Lib/src/Language";
import { formatFightAffectionShare } from "../utils/FightAffectionDisplayUtils";
import {
	FightAffectionShares, FightAffectionStartingState
} from "../../../Lib/src/types/FightAffection";

/**
 * Values of the effects dealt to the opponent that an affection may change, with the part of the affection
 */
const DEALT_AFFECTION_SHARES: Partial<Record<string, keyof FightAffectionShares>> = {
	damages: "damages",
	energy: "opponentEnergy"
};

/**
 * Values of the effects received by the fighter that an affection may change, with the part of the affection
 */
const RECEIVED_AFFECTION_SHARES: Partial<Record<string, keyof FightAffectionShares>> = {
	energy: "energy"
};

/**
 * Whether a history item tells the effect of an alteration on the fighter suffering it
 * @param packet
 */
function isAlterationItem(packet: CommandFightHistoryItemPacket): boolean {
	return Object.values(FightAlterationState)
		.includes(packet.status as FightAlterationState);
}

export class CrowniclesHistoryCachedMessage extends CrowniclesCachedMessage<CommandFightHistoryItemPacket> {
	private usernamesCachePlayer = new Map<string, string>();

	private usernamesCacheMonster = new Map<string, string>();

	readonly duration = 30;

	historyContent: string;

	constructor(originalMessageId: string) {
		super(originalMessageId);
		this.historyContent = "";
	}

	get type(): string {
		return "history";
	}

	updateMessage = async (packet: CommandFightHistoryItemPacket, context: PacketContext): Promise<null> => {
		const lng = DiscordCache.getInteraction(context.discord!.interaction)?.userLanguage ?? context.discord!.language;
		await this.ensureFighterNameCached(packet, lng);

		const newLine = packet.affectionStartingState
			? this.buildAffectionStartingStateLine(packet, packet.affectionStartingState, lng)
			: this.buildActionLine(packet, lng);

		if (this.historyContent.length + newLine.length <= FightConstants.MAX_HISTORY_LENGTH) {
			this.historyContent = `${this.historyContent}\n${newLine}`;
			await this.post({ content: this.historyContent });
			return null;
		}
		this.storedMessage = undefined;
		this.historyContent = newLine;
		await this.post({ content: this.historyContent });
		CrowniclesCachedMessages.markAsReupload(CrowniclesCachedMessages.getOrCreate(this.originalMessageId, CrowniclesFightStatusCachedMessage));
		CrowniclesCachedMessages.markAsReupload(CrowniclesCachedMessages.getOrCreate(this.originalMessageId, CrowniclesActionChooseCachedMessage));
		return null;
	};

	/**
	 * Build the line of an action or of an alteration, with its effects on the fighter and on its opponent
	 * @param packet
	 * @param lng
	 */
	private buildActionLine(packet: CommandFightHistoryItemPacket, lng: Language): string {
		let newLine = this.buildIntroLine(packet, lng);

		if (packet.fightActionEffectReceived) {
			newLine += this.manageReceivedEffects(packet, lng);
		}

		// Then we need to display the side effects of the attack or alteration if there are any
		if (packet.fightActionEffectDealt) {
			newLine += this.manageSideEffects(packet, lng);
		}
		return newLine;
	}

	/**
	 * Build the line telling, before the first turn, the starting state the affection of a fighter gives: set, or avoided
	 * by the enchantment of its weapon
	 * @param packet
	 * @param affectionStartingState
	 * @param lng
	 */
	private buildAffectionStartingStateLine(packet: CommandFightHistoryItemPacket, affectionStartingState: FightAffectionStartingState, lng: Language): string {
		const {
			affectionId, startingState
		} = affectionStartingState;
		return i18n.t(`commands:fight.actions.affectionStartingState.${startingState.outcome}.${affectionId}`, {
			lng,
			fighter: this.getFighterName(packet),
			enchantmentId: startingState.enchantmentId
		});
	}

	/**
	 * The display name of the fighter (player or monster) of a history item, once cached
	 * @param packet
	 */
	private getFighterName(packet: CommandFightHistoryItemPacket): string | undefined {
		if (packet.fighterKeycloakId) {
			return this.usernamesCachePlayer.get(packet.fighterKeycloakId);
		}
		return packet.monsterId ? this.usernamesCacheMonster.get(packet.monsterId) : undefined;
	}

	/**
	 * The part of the affection in a value of the action, empty when the affection did not change it
	 * @param packet
	 * @param shareKey - The value in the shares of the packet
	 * @param lng
	 */
	private formatAffectionShare(packet: CommandFightHistoryItemPacket, shareKey: keyof FightAffectionShares | undefined, lng: Language): string {
		const share = shareKey ? packet.affectionShares?.[shareKey] : undefined;
		return share ? formatFightAffectionShare(share, shareKey === "damages" ? "damages" : "energy", lng) : "";
	}

	/**
	 * Cache the display name of the fighter (player or monster) of the given history item.
	 * @param packet
	 * @param lng
	 */
	private async ensureFighterNameCached(packet: CommandFightHistoryItemPacket, lng: Language): Promise<void> {
		if (packet.fighterKeycloakId && !this.usernamesCachePlayer.has(packet.fighterKeycloakId)) {
			this.usernamesCachePlayer.set(packet.fighterKeycloakId, await DisplayUtils.getEscapedUsername(packet.fighterKeycloakId, lng));
		}
		else if (packet.monsterId && !this.usernamesCacheMonster.has(packet.monsterId)) {
			this.usernamesCacheMonster.set(packet.monsterId, i18n.t(`models:monsters.${packet.monsterId}.name`, { lng }));
		}
	}

	/**
	 * Build the intro line of a history item (emote + fighter name + main message).
	 * @param packet
	 * @param lng
	 */
	private buildIntroLine(packet: CommandFightHistoryItemPacket, lng: Language): string {
		const emote = packet.pet
			? CrowniclesIcons.pets[packet.pet.typeId][packet.pet.sex === StringConstants.SEX.FEMALE.short ? "emoteFemale" : "emoteMale"]
			: CrowniclesIcons.fightActions[packet.fightActionId];
		return i18n.t("commands:fight.actions.intro", {
			lng,
			emote,
			fighter: this.getFighterName(packet)
		}) + this.manageMainMessage(packet, lng);
	}

	private manageSideEffects(packet: CommandFightHistoryItemPacket, lng: Language): string {
		// An alteration hurts the fighter suffering it, not its opponent
		const target = isAlterationItem(packet) ? "self" : "opponent";
		let sideEffectString = "";
		Object.entries(packet.fightActionEffectDealt ?? {})
			.forEach(([key, value]) => {
				if (typeof value === "number") {
					const operator = value >= 0 ? FightConstants.OPERATOR.PLUS : FightConstants.OPERATOR.MINUS;
					sideEffectString += i18n.t(`commands:fight.actions.fightActionEffects.${target}.${key}`, {
						lng,
						operator,
						amount: Math.abs(value)
					}) + this.formatAffectionShare(packet, DEALT_AFFECTION_SHARES[key], lng);
				}
				else if (value) {
					sideEffectString += i18n.t(`commands:fight.actions.fightActionEffects.${target}.${key}`, {
						lng,
						effect: i18n.t(`models:fight_actions.${value}.name`, { lng })
					});
				}
			});
		return sideEffectString;
	}

	private manageMainMessage(packet: CommandFightHistoryItemPacket, lng: Language): string {
		if (
			isAlterationItem(packet)
			|| Object.values(PetAssistanceState)
				.includes(packet.status as PetAssistanceState)
		) {
			// The fightAction is an alteration or pet assistance
			return i18n.t(`models:fight_actions.${packet.fightActionId}.${packet.status}`, {
				lng,
				petNickname: this.resolvePetNickname(packet, lng)
			});
		}
		else if (packet.customMessage) {
			return i18n.t(`models:fight_actions.${packet.fightActionId}.customMessage`, {
				lng
			});
		}
		else if (packet.customMessageFail) {
			return i18n.t(`models:fight_actions.${packet.fightActionId}.customMessageFail`, {
				lng
			});
		}

		// The fightAction is an attack
		return StringUtils.getRandomTranslation(
			`commands:fight.actions.attacksResults.${packet.status}`,
			lng,
			{
				article: i18n.t(`models:fight_actions.${packet.fightActionId}.article`, { lng }),
				attack: i18n.t(`models:fight_actions.${packet.fightActionId}.name`, {
					lng,
					count: 1
				})
			}
		);
	}

	/**
	 * Resolve the pet nickname to display for an alteration or pet assistance message,
	 * or undefined when no pet is involved.
	 * @param packet
	 * @param lng
	 */
	private resolvePetNickname(packet: CommandFightHistoryItemPacket, lng: Language): string | undefined {
		if (!packet.pet) {
			return undefined;
		}
		return packet.pet.nickname ? packet.pet.nickname : DisplayUtils.getPetTypeName(lng, packet.pet.typeId, packet.pet.sex);
	}

	private manageReceivedEffects(packet: CommandFightHistoryItemPacket, lng: Language): string {
		let effectsString = "";
		Object.entries(packet.fightActionEffectReceived ?? {})
			.forEach(([key, value]) => {
				if (typeof value === "number") {
					effectsString += i18n.t(`commands:fight.actions.fightActionEffects.self.${key}`, {
						lng,
						operator: value >= 0 ? FightConstants.OPERATOR.PLUS : FightConstants.OPERATOR.MINUS,
						amount: Math.abs(value)
					}) + this.formatAffectionShare(packet, RECEIVED_AFFECTION_SHARES[key], lng);
				}
				else if (value) {
					effectsString += i18n.t(`commands:fight.actions.fightActionEffects.self.${key}`, {
						lng,
						effect: i18n.t(`models:fight_actions.${value}.name`, { lng })
					});
				}
			});
		return effectsString;
	}
}
