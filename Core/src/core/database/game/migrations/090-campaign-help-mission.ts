import { QueryInterface } from "sequelize";

/** Position of the help mission in the campaign, right after the map one: the newcomer meets it on the road to the first village. */
const POSITION = 7;

/** Campaign positions of the onboarding before this migration: a player past them does not need to discover the help any more. */
const PREVIOUS_ONBOARDING_LENGTH = 8;

/** Mission standing at the position of the help mission once it is removed */
const NEXT_MISSION = {
	missionId: "visitCityNpc", missionVariant: 2, missionObjective: 1, gemsToWin: 1, xpToWin: 15, moneyToWin: 0
};

/*
 * The onboarding asks the newcomer to open the help (#4125), which leads to the player's guide.
 * A player still in the onboarding receives the new mission; a player past it or done with the campaign
 * finds it completed, so that the campaign never sends them back to it.
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	// One transaction: a retry after a failure halfway would insert the mission a second time
	await context.sequelize.transaction(async transaction => {
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignBlob = CONCAT(
				SUBSTR(campaignBlob, 1, ${POSITION - 1}),
				IF(campaignProgression = 0 OR campaignProgression > ${PREVIOUS_ONBOARDING_LENGTH}, '1', '0'),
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
		// A player on the help mission goes on with the mission that follows it
		await context.sequelize.query(`
			UPDATE mission_slots ms
			JOIN player_missions_info pmi ON pmi.playerId = ms.playerId
			SET ms.missionId = :missionId,
			    ms.missionVariant = :missionVariant,
			    ms.missionObjective = :missionObjective,
			    ms.gemsToWin = :gemsToWin,
			    ms.xpToWin = :xpToWin,
			    ms.moneyToWin = :moneyToWin,
			    ms.numberDone = 0,
			    ms.saveBlob = NULL
			WHERE ms.expiresAt IS NULL
			  AND ms.missionId = 'commandHelp'
			  AND pmi.campaignProgression = ${POSITION}
		`, {
			replacements: NEXT_MISSION,
			transaction
		});
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignBlob = CONCAT(SUBSTR(campaignBlob, 1, ${POSITION - 1}), SUBSTR(campaignBlob, ${POSITION + 1}))
			WHERE LENGTH(campaignBlob) >= ${POSITION}
		`, { transaction });
		await context.sequelize.query(`
			UPDATE player_missions_info
			SET campaignProgression = campaignProgression - 1
			WHERE campaignProgression > ${POSITION}
		`, { transaction });
	});
}
