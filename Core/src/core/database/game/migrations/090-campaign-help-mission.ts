import {
	QueryInterface, QueryTypes
} from "sequelize";
import { CampaignData } from "../../../../data/Campaign";

/** Position of the help mission in the campaign, right after the map one: the newcomer meets it on the road to the first village. */
const POSITION = 7;

/** Campaign positions of the onboarding before this migration: a player past them does not need to discover the help any more. */
const PREVIOUS_ONBOARDING_LENGTH = 8;

/*
 * The onboarding asks the newcomer to open the help (#4125), which leads to the player's guide.
 * Migrations 065 and 087 sent some veterans back to the map. Their later completions
 * still show that they have already passed the onboarding.
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	// One transaction: a retry after a failure halfway would insert the mission a second time
	await context.sequelize.transaction(async transaction => {
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignBlob = CONCAT(
				SUBSTR(campaignBlob, 1, ${POSITION - 1}),
				IF(campaignProgression = 0 OR campaignProgression > ${PREVIOUS_ONBOARDING_LENGTH}
					OR LOCATE('1', campaignBlob, ${PREVIOUS_ONBOARDING_LENGTH + 1}) > 0, '1', '0'),
				SUBSTR(campaignBlob, ${POSITION})
			)
			WHERE LENGTH(campaignBlob) >= ${POSITION - 1}
		`, { transaction });
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignProgression = campaignProgression + 1
			WHERE campaignProgression >= ${POSITION}
		`, { transaction });
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.sequelize.transaction(async transaction => {
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignBlob = CONCAT(SUBSTR(campaignBlob, 1, ${POSITION - 1}), SUBSTR(campaignBlob, ${POSITION + 1}))
			WHERE LENGTH(campaignBlob) >= ${POSITION}
		`, { transaction });
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignProgression = IF(campaignProgression = ${POSITION}, LOCATE('0', campaignBlob), campaignProgression - 1)
			WHERE campaignProgression >= ${POSITION}
		`, { transaction });

		// A player sent back to help may have already earned the city or class reward.
		const helpSlot = "ms.expiresAt IS NULL AND ms.missionId = 'commandHelp'";
		const positions = await context.sequelize.query<{ campaignProgression: number }>(
			`SELECT DISTINCT pmi.campaignProgression FROM mission_slots ms
			 JOIN player_missions_info pmi ON pmi.playerId = ms.playerId WHERE ${helpSlot}`,
			{
				type: QueryTypes.SELECT, transaction
			}
		);
		const previous = CampaignData.getMissions().filter(mission => mission.missionId !== "commandHelp");
		for (const { campaignProgression } of positions) {
			// The campaign retains a completed slot when no mission is left.
			const mission = previous[(campaignProgression || previous.length) - 1];
			await context.sequelize.query(`
				UPDATE mission_slots ms
				JOIN player_missions_info pmi ON pmi.playerId = ms.playerId
				JOIN players p ON p.id = ms.playerId
				SET ms.missionId = :missionId,
				    ms.missionVariant = :missionVariant,
				    ms.missionObjective = :missionObjective,
				    ms.gemsToWin = :gemsToWin,
				    ms.xpToWin = :xpToWin,
				    ms.moneyToWin = :moneyToWin,
				    ms.numberDone = CASE
				        WHEN :campaignProgression = 0 THEN :missionObjective
				        WHEN :missionId = 'chooseClass' THEN IF(p.class <> 0, 1, 0)
				        WHEN :missionId = 'reachLevel' THEN p.level
				        ELSE 0 END,
				    ms.saveBlob = NULL
				WHERE ${helpSlot}
				  AND pmi.campaignProgression = :campaignProgression
			`, {
				replacements: {
					...mission, campaignProgression
				},
				transaction
			});
		}
	});
}
