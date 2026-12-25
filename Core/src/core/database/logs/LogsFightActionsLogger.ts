import { LogsFightsActions } from "./models/LogsFightsActions";
import { LogsFightsActionsUsed } from "./models/LogsFightsActionsUsed";
import { LogsPveFightsActionsUsed } from "./models/LogsPveFightsActionsUsed";
import type { PlayerBaseFighter } from "../../fights/fighter/PlayerBaseFighter";

/**
 * How many times a fighter used each fight action, by action id
 * @param fighter
 */
function countFightActionsUsed(fighter: PlayerBaseFighter): { [action: string]: number } {
	const fightActionsUsed: { [action: string]: number } = {};
	for (const fightAction of fighter.fightActionsHistory) {
		if (fightActionsUsed[fightAction.id]) {
			fightActionsUsed[fightAction.id]++;
		}
		else {
			fightActionsUsed[fightAction.id] = 1;
		}
	}
	return fightActionsUsed;
}

/**
 * Log the fight actions a fighter used, each with the number of times it was used
 * @param fighter
 * @param create - Creates the log of an action used, from its id in the fight actions table
 */
async function logFightActionsUsed(fighter: PlayerBaseFighter, create: (actionId: number, count: number) => Promise<unknown>): Promise<void> {
	for (const [action, count] of Object.entries(countFightActionsUsed(fighter))) {
		const [fightAction] = await LogsFightsActions.findOrCreate({
			where: {
				name: action,
				classId: fighter.player.class
			}
		});
		await create(fightAction.id, count);
	}
}

/**
 * Log the fight actions the two players of a fight used
 * @param fightId - Id of the logged fight result
 * @param fightInitiator
 * @param player2
 */
export async function logPvpFightActionsUsed(fightId: number, fightInitiator: PlayerBaseFighter, player2: PlayerBaseFighter): Promise<void> {
	for (const fighter of [fightInitiator, player2]) {
		await logFightActionsUsed(fighter, (actionId, count) => LogsFightsActionsUsed.create({
			fightId,
			player: fighter === fightInitiator ? 1 : 2,
			actionId,
			count
		}));
	}
}

/**
 * Log the fight actions the player of a pve fight used
 * @param pveFightId - Id of the logged pve fight result
 * @param fighter
 */
export async function logPveFightActionsUsed(pveFightId: number, fighter: PlayerBaseFighter): Promise<void> {
	await logFightActionsUsed(fighter, (actionId, count) => LogsPveFightsActionsUsed.create({
		pveFightId,
		actionId,
		count
	}));
}
