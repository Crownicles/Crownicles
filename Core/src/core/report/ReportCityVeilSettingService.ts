import { Player } from "../database/game/models/Player";
import { PlayerTalismansManager } from "../database/game/models/PlayerTalismans";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityOfferChangedRes, CommandReportRoyalBlacksmithNotEnoughMoneyRes, CommandReportRoyalBlacksmithVeilSettingRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { getCurrentVeilStep } from "../quests/VeilTalismanQuest";
import { completeVeilStepUnderLock } from "../quests/VeilTalismanSteps";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";

async function setCrystalsUnderLock(player: Locked<Player>, response: CrowniclesPacket[]): Promise<void> {
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	if (getCurrentVeilStep(talismans) !== "royalSetting") {
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
		return;
	}
	const price = VeilTalismanConstants.SETTING_PRICE;
	if (player.money < price) {
		response.push(makePacket(CommandReportRoyalBlacksmithNotEnoughMoneyRes, { missingMoney: price - player.money }));
		return;
	}
	await player.spendMoney({
		amount: price, response, reason: NumberChangeReason.VEIL_SETTING
	});
	response.push(makePacket(CommandReportRoyalBlacksmithVeilSettingRes, { price }));
	await completeVeilStepUnderLock(player, talismans, response);
}

/**
 * The royal blacksmith sets the crystals of the veil talisman, which completes this step of its quest.
 * The step and the money are checked again under lock: two clicks only pay once
 */
export async function handleVeilSettingReaction(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerAndMissionsSafe(player, "veil talisman setting", lockedPlayer =>
		bufferUntilCommit(response, packets => setCrystalsUnderLock(lockedPlayer, packets)));
}
