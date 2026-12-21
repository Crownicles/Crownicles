import { QueryInterface } from "sequelize";

// Positions after 087, 089 and 090. Only the reward changed, not the progress already earned.
const REWARDS = [
	{
		position: 2, mission: "spendTokens", before: 20, after: 10
	},
	{
		position: 3, mission: "earnMoney", before: 25, after: 10
	},
	{
		position: 4, mission: "findOrBuyItem", before: 20, after: 15
	},
	{
		position: 5, mission: "drinkPotion", before: 25, after: 15
	},
	{
		position: 6, mission: "commandMap", before: 40, after: 15
	},
	{
		position: 8, mission: "visitCityNpc", before: 30, after: 15
	}
];

async function updateRewards(context: QueryInterface, target: "before" | "after"): Promise<void> {
	await context.sequelize.transaction(async transaction => {
		for (const reward of REWARDS) {
			await context.sequelize.query(`
				UPDATE mission_slots ms
				JOIN player_missions_info pmi ON pmi.playerId = ms.playerId
				SET ms.xpToWin = :xp
				WHERE ms.expiresAt IS NULL AND pmi.campaignProgression = :position
				  AND ms.missionId = :mission AND ms.xpToWin = :previous
			`, {
				transaction,
				replacements: {
					position: reward.position,
					mission: reward.mission,
					xp: reward[target],
					previous: target === "after" ? reward.before : reward.after
				}
			});
		}
	});
}

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await updateRewards(context, "after");
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await updateRewards(context, "before");
}
