import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	BaseMission, CompletedMission
} from "../../types/CompletedMission";
import { RecipeDisplayInfo } from "../../types/CookingTypes";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class MissionsCompletedPacket extends CrowniclesPacket {
	keycloakId!: string;

	missions!: CompletedMission[];

	// Applied once to the combined payout, not separately to each mission.
	moneyBlessingBonus?: number;

	/**
	 * The next campaign mission to complete, if a campaign mission was just completed
	 * and the campaign is not finished. Lets the player see what comes next without /mission.
	 */
	nextCampaignMission?: BaseMission;

	/**
	 * Cooking recipes unlocked by reaching a campaign progression milestone.
	 */
	discoveredRecipes?: RecipeDisplayInfo[];
}
