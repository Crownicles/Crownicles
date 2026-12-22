/* @lockInherited — saves in this file run under MissionsController.update's withLockedEntities on the Player and PlayerMissionsInfo rows, via completeAndUpdateMissionsUnderLock -> Campaign.updatePlayerCampaign. The MissionSlot row for the active campaign is mutated only through this flow, so the parent Player lock serialises it. */
import MissionSlot, { MissionSlots } from "../database/game/models/MissionSlot";
import { MissionsController } from "./MissionsController";
import Player from "../database/game/models/Player";
import PlayerMissionsInfo from "../database/game/models/PlayerMissionsInfo";
import { crowniclesInstance } from "../../app";
import { CampaignData } from "../../data/Campaign";
import {
	CompletedMission, MissionType
} from "../../../../Lib/src/types/CompletedMission";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";

export class Campaign {
	private static maxCampaignCache = -1;

	/**
	 * Get the maximum number of campaign missions
	 */
	static getMaxCampaignNumber(): number {
		if (this.maxCampaignCache === -1) {
			this.maxCampaignCache = CampaignData.getMissions().length;
		}
		return this.maxCampaignCache;
	}

	/**
	 * Check if the given campaign blob has a next mission to complete
	 * @param campaignBlob
	 */
	static hasNextCampaign(campaignBlob: string): boolean {
		return campaignBlob.includes("0");
	}

	/**
	 * Find the next campaign index to complete in the given campaign blob
	 * @param campaignBlob
	 */
	static findNextCampaignIndex(campaignBlob: string): number {
		return campaignBlob.indexOf("0");
	}

	/**
	 * Whether the campaign slot holds the current campaign mission, completed but not rewarded yet.
	 * A mission update only advances the campaign when it completes the slot itself: a slot completed outside of it,
	 * e.g. by the daily job validating the `maxTokensReached` missions in bulk, would otherwise stay stuck (#5201).
	 * A completed slot which is not the current campaign mission is a stale one left by a campaign migration: it is not rewarded
	 * @param campaignSlot
	 * @param missionInfo
	 */
	static isCurrentMissionCompleted(campaignSlot: MissionSlot | undefined, missionInfo: PlayerMissionsInfo): boolean {
		if (!campaignSlot?.isCompleted() || missionInfo.campaignProgression === 0) {
			return false;
		}
		const currentMission = CampaignData.getMissions()[missionInfo.campaignProgression - 1];
		return currentMission?.missionId === campaignSlot.missionId
			&& currentMission.missionVariant === campaignSlot.missionVariant;
	}

	public static async completeCampaignMissions(player: Locked<Player>, missionInfo: Locked<PlayerMissionsInfo>, completedCampaign: boolean, campaign: MissionSlot): Promise<CompletedMission[]> {
		if (!completedCampaign) {
			return [];
		}

		const completedMissions: CompletedMission[] = [];
		while (campaign.isCompleted()) {
			const currentCampaignData = CampaignData.getMissions()[missionInfo.campaignProgression - 1];
			completedMissions.push({
				...campaign.toJSON(),
				missionType: MissionType.CAMPAIGN,
				pointsToWin: 0, // Campaign doesn't give points
				tokensToWin: currentCampaignData?.tokensToWin,
				petRewardTypeId: currentCampaignData?.petRewardTypeId
			});
			const campaignBlob = missionInfo.getCampaignBlob();
			missionInfo.campaignBlob = `${campaignBlob.slice(0, missionInfo.campaignProgression - 1)}1${campaignBlob.slice(missionInfo.campaignProgression)}`;
			missionInfo.campaignProgression = this.hasNextCampaign(missionInfo.campaignBlob) ? this.findNextCampaignIndex(missionInfo.campaignBlob) + 1 : 0;
			crowniclesInstance.logsDatabase.logMissionCampaignProgress(player.keycloakId, missionInfo.campaignProgression)
				.then();
			if (!this.hasNextCampaign(missionInfo.campaignBlob)) {
				break;
			}
			const prop = CampaignData.getMissions()[missionInfo.campaignProgression - 1];
			Object.assign(campaign, {
				...campaign,
				missionVariant: prop.missionVariant,
				gemsToWin: prop.gemsToWin,
				xpToWin: prop.xpToWin,
				numberDone: await MissionsController.getMissionInterface(prop.missionId).initialNumberDone(player, prop.missionVariant) as number,
				missionId: prop.missionId,
				missionObjective: prop.missionObjective,
				moneyToWin: prop.moneyToWin,
				saveBlob: null
			});
		}
		if (completedMissions.length !== 0) {
			await Promise.all([campaign.save(), missionInfo.save()]);
		}
		return completedMissions;
	}

	public static async updatePlayerCampaign(completedCampaign: boolean, player: Locked<Player>, missionInfo: Locked<PlayerMissionsInfo>): Promise<CompletedMission[]> {
		if (!completedCampaign) {
			return [];
		}
		const campaign = await MissionSlots.getCampaignOfPlayer(player.id);
		if (Campaign.hasNextCampaign(missionInfo.getCampaignBlob())) {
			return this.completeCampaignMissions(player, missionInfo, completedCampaign, campaign);
		}
		return [];
	}

	/**
	 * Get the default campaign blob
	 */
	static getDefaultCampaignBlob(): string {
		return "0".repeat(this.getMaxCampaignNumber());
	}

	/**
	 * Get the amount of missions completed in the given campaign blob
	 * @param campaignBlob
	 */
	static getAmountOfCampaignCompleted(campaignBlob: string): number {
		return campaignBlob.split("1").length - 1;
	}
}
