import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { PetFood } from "../../../../Lib/src/types/PetFood";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_REMEDIES, AlterationConstants
} from "../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CommandPetFeedRationEatenOutcome } from "../../../../Lib/src/packets/commands/CommandPetFeedPacket";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { hasAffectionFlag } from "./AffectionFlags";
import {
	AlterationNotice, applyAffectionUnderLock, cureAffectionUnderLock
} from "./PlayerAlterations";
import {
	snapshotAffection, tellFallenAffection
} from "./AffectionSheet";

/**
 * What the ration did to the hungry character who ate it
 */
export type RationEaten = {
	outcome: CommandPetFeedRationEatenOutcome;

	// The affection of the character once the ration made them sick
	affectionId?: string;
};

type DatedNotice = AlterationNotice & { date: Date };

type RationEffect = (player: Locked<Player>, notice: DatedNotice) => Promise<RationEaten>;

/**
 * Whether the character already ate a ration during their current hunger
 */
function hasEatenRationDuringAffection(player: Player): boolean {
	return (player.rationEatenAt?.valueOf() ?? Number.NEGATIVE_INFINITY) >= (player.affectionStartDate?.valueOf() ?? 0);
}

/**
 * Whether the hungry character eats the ration meant for their pet: only the first ration of this hunger, they hold
 * back for the next ones
 * @param player
 * @param date
 */
export function eatsPetRation(player: Player, date: Date): boolean {
	return hasAffectionFlag(player, "hungry", date) && !hasEatenRationDuringAffection(player);
}

/**
 * The meat and the salad make the character sick, through the usual application of an affection
 */
async function fallSickUnderLock(player: Locked<Player>, notice: DatedNotice): Promise<RationEaten> {
	const previous = snapshotAffection(player, notice.date);
	await applyAffectionUnderLock(player, Effect.SICK, {
		date: notice.date,
		reason: NumberChangeReason.PET_FEED
	});
	await tellFallenAffection(player, Effect.SICK, notice.response, previous);
	return {
		outcome: CommandPetFeedRationEatenOutcome.SICK,
		affectionId: player.affectionId
	};
}

/**
 * The ultimate soup is a meal for the character, which cures the hunger once in a while
 */
async function eatUltimateFoodUnderLock(player: Locked<Player>, notice: DatedNotice): Promise<RationEaten> {
	const cured = RandomUtils.crowniclesRandom.bool(AlterationConstants.HUNGRY_ULTIMATE_FOOD_CURE_CHANCE)
		&& await cureAffectionUnderLock(player, ALTERATION_REMEDIES.MEAL, notice);
	return { outcome: cured ? CommandPetFeedRationEatenOutcome.HUNGER_CURED : CommandPetFeedRationEatenOutcome.STILL_HUNGRY };
}

/**
 * The treat is spat out, without any other effect
 */
function spitOutTreat(): Promise<RationEaten> {
	return Promise.resolve({ outcome: CommandPetFeedRationEatenOutcome.SPAT_OUT });
}

const RATION_EFFECTS: Record<PetFood, RationEffect> = {
	[PetFood.MEAT]: fallSickUnderLock,
	[PetFood.SALAD]: fallSickUnderLock,
	[PetFood.ULTIMATE]: eatUltimateFoodUnderLock,
	[PetFood.CANDY]: spitOutTreat
};

/**
 * The hungry character eats the ration meant for their pet, already consumed by the caller: remember it for this hunger,
 * then apply what the ration does to them. The pet is not fed. The caller holds the player and missions locks
 * @param player
 * @param food
 * @param notice
 */
export async function eatPetRationUnderLock(player: Locked<Player>, food: PetFood, notice: DatedNotice): Promise<RationEaten> {
	player.rationEatenAt = notice.date;
	await player.save();
	return await RATION_EFFECTS[food](player, notice);
}
