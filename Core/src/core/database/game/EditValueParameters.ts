import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { NumberChangeReason } from "../../../../../Lib/src/constants/LogsConstants";
import { HealthAffectionShare } from "../../../../../Lib/src/types/AlterationTypes";

export type EditValueParameters = {
	amount: number;
	response: CrowniclesPacket[];
	reason: NumberChangeReason;
	ignoreBlessing?: boolean;
};

export type MissionHealthParameter = {
	shouldPokeMission: boolean;
	overHealCountsForMission: boolean;
};

export type HealthEditValueParameters = EditValueParameters & {
	missionHealthParameter?: MissionHealthParameter;

	// The caller includes the affection's impact in its own result instead of sending a separate notice.
	inlineAffectionShare?: boolean;

	/**
	 * The loss is not a hit (a oneshot, the rescale of a class change, a test command): the cap of a single loss does not apply
	 */
	uncappedLoss?: boolean;
};

/**
 * What a health change actually did
 */
export type HealthChange = {

	// Health actually gained (negative when lost), once the affection and the bounds of the health applied
	applied: number;

	// Present when the affection of the player changed the amount
	share?: HealthAffectionShare;
};
