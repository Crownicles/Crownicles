import {
	Op, Sequelize
} from "sequelize";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RoyalLetterNotificationPacket } from "../../../../Lib/src/packets/notifications/RoyalLetterNotificationPacket";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import { Player } from "../database/game/models/Player";
import { PlayerMissionsInfo } from "../database/game/models/PlayerMissionsInfo";
import { PacketUtils } from "../utils/PacketUtils";
import { dueRoyalLetter } from "./RoyalMail";

/**
 * Newcomers whose next letter is due, grouped by the number of this letter
 */
async function dueLettersOfNewcomers(now: Date): Promise<Map<number, number[]>> {
	const newcomers = await PlayerMissionsInfo.findAll({
		where: {
			royalLettersReceived: { [Op.lt]: OnboardingConstants.ROYAL_MAIL.LETTERS },
			lastRoyalLetterAt: { [Op.ne]: null },
			royalLettersNotified: { [Op.lte]: Sequelize.col("royalLettersReceived") }
		}
	});
	const playersByLetter = new Map<number, number[]>();
	for (const info of newcomers) {
		const letter = dueRoyalLetter(info, now);
		if (letter !== null) {
			playersByLetter.set(letter, [...playersByLetter.get(letter) ?? [], info.playerId]);
		}
	}
	return playersByLetter;
}

/**
 * Tell each newcomer once that their next letter is due: the letter and its gifts wait for their next report.
 * The notified letter is stored before sending, so that a letter is never announced twice.
 */
export async function processDueRoyalLetterNotifications(now = new Date()): Promise<void> {
	const playersByLetter = await dueLettersOfNewcomers(now);
	if (playersByLetter.size === 0) {
		return;
	}
	for (const [letter, playerIds] of playersByLetter) {
		await PlayerMissionsInfo.update({ royalLettersNotified: letter }, { where: { playerId: playerIds } });
	}
	const players = await Player.findAll({
		attributes: ["keycloakId"],
		where: {
			id: [...playersByLetter.values()].flat(),
			banned: false
		}
	});
	if (players.length > 0) {
		PacketUtils.sendNotifications(players.map(player => makePacket(RoyalLetterNotificationPacket, { keycloakId: player.keycloakId })));
	}
}
