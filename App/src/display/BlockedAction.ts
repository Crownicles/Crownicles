import { Blocked } from "ws-packets/src/fromServer/common/Blocked";
import { FromServerPacket } from "ws-packets/src/fromServer/FromServerPacket";
import { i18n } from "@/src/translations/i18n";

/** Core names what it is waiting for, except here: too many requests at once is a sentence of its own. */
const COOLDOWN = "cooldown";

/** What the player has to settle first, in Discord's words; a reason this version does not know stays unnamed. */
export function blockedMessage(reasons: readonly string[]): string {
	if (reasons.includes(COOLDOWN)) {
		return i18n.t(`error:blockedContext.${COOLDOWN}`);
	}
	const known = [...new Set(reasons)].map(reason => `error:blockedContext.${reason}`).filter(key => i18n.exists(key));
	return known.length > 0
		? i18n.t("error:playerBlocked", { reasons: known.map(key => i18n.t(key)).join(", ") })
		: i18n.t("app:collector.pending");
}

/** Why Core did nothing of a request, when another action holds the player. */
export function blockedAnswerMessage(answer: {
	packetName: string; packet: FromServerPacket;
}): string {
	return blockedMessage(answer.packetName === Blocked.wireName ? (answer.packet as Blocked).reasons : []);
}
