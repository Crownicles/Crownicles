import {
	BaseMission, MissionRewardToWin
} from "../../../../Lib/src/types/CompletedMission";
import { MissionUtils } from "../../../../Lib/src/utils/MissionUtils";
import { getRiskCategoryName } from "../../../../Lib/src/utils/ExpeditionUtils";
import {
	Mission, MISSION_VARIANTS, MissionReward
} from "../../../../WsPackets/src/objects/Mission";

export function missionReward({
	pointsToWin, xpToWin, gemsToWin, moneyToWin, tokensToWin, petRewardTypeId
}: MissionRewardToWin): MissionReward {
	return {
		points: pointsToWin,
		experience: xpToWin,
		gems: gemsToWin,
		money: moneyToWin,
		...tokensToWin ? { tokens: tokensToWin } : {},
		...petRewardTypeId === undefined ? {} : { petRewardTypeId }
	};
}

export function missionData(mission: BaseMission): Mission {
	const {
		saveBlob, expectedReward, ...identity
	} = mission;
	const data = {
		...identity, ...expectedReward ? { expectedReward: missionReward(expectedReward) } : {}
	};
	if (mission.missionId === MISSION_VARIANTS.EXPEDITION_RISK) {
		return {
			...data, riskCategory: getRiskCategoryName(mission.missionVariant)
		};
	}
	if (mission.missionId !== MISSION_VARIANTS.TRAVEL) {
		return data;
	}
	const progress = saveBlob ? MissionUtils.fromPlaceToPlaceDataFromSaveBlob(Buffer.from(saveBlob, "binary")) : null;
	return {
		...data,
		travel: {
			...MissionUtils.fromPlaceToPlaceParamsFromVariant(mission.missionVariant),
			...progress ? { progress } : {}
		}
	};
}
