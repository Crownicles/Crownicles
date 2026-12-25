import type { CommandProfilePacketRes } from "../../../../Lib/src/packets/commands/CommandProfilePacket";
import { AFFECTION_BLOCKING_FLAGS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_REMEDIES,
	AlterationConstants,
	AlterationRemedy,
	COOKED_REMEDIES,
	COOKED_REMEDY_AVAILABILITIES,
	CookedRemedy,
	CookedRemedyAvailability
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	REMEDY_SOURCES, RemedySource, SHOWN_AFFECTION_EFFECTS, ShownAffectionEffect
} from "../../../../Lib/src/constants/AffectionSheetConstants";
import {
	AffectionSheet, RemedyAvailability
} from "../../../../Lib/src/types/AffectionSheet";
import { CityDataController } from "../../data/City";
import { CookingRecipeDataController } from "../../data/CookingRecipeData";
import { RecipeDiscoverySource } from "../../../../Lib/src/constants/CookingConstants";
import {
	isDiscoveredFrom, RecipeDiscoveryService
} from "../cooking/RecipeDiscoveryService";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { getCookedRemedyLocation } from "./CookedRemedies";
import { hasEatenRationDuringAffection } from "./AffectionFlags";

/**
 * What the sheet of a remedy depends on, read once per sheet
 */
type RemedyContext = {
	player: Player;
	date: Date;

	// The player stays in a city whose inn serves beds and meals
	isAtCityInn: boolean;
};

type OtherRemedy = typeof ALTERATION_REMEDIES[keyof typeof ALTERATION_REMEDIES];

function isCookedRemedy(remedy: AlterationRemedy): remedy is CookedRemedy {
	return (Object.values(COOKED_REMEDIES) as AlterationRemedy[]).includes(remedy);
}

const SOURCE_OF_COOKED_REMEDY_AVAILABILITY: Record<CookedRemedyAvailability, RemedySource> = {
	[COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY]: REMEDY_SOURCES.INVENTORY,
	[COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN]: REMEDY_SOURCES.RECIPE_KNOWN,
	[COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN_WITHOUT_FURNACE]: REMEDY_SOURCES.RECIPE_KNOWN_WITHOUT_FURNACE,
	[COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN]: REMEDY_SOURCES.RECIPE_UNKNOWN
};

type RecipeHint = Pick<RemedyAvailability, "source" | "cookingLevel" | "progression">;

function adventureRecipeHint(potionId: number): RecipeHint {
	const [recipe] = CookingRecipeDataController.instance.getRecipesOfPotion(potionId);
	if (!recipe) {
		return { source: REMEDY_SOURCES.RECIPE_UNKNOWN };
	}
	if (isDiscoveredFrom(recipe, RecipeDiscoverySource.FARMER) && isDiscoveredFrom(recipe, RecipeDiscoverySource.GASPARD_JO)) {
		return { source: REMEDY_SOURCES.RECIPE_MERCHANTS };
	}
	const requiredLevel = RecipeDiscoveryService.getProgressionUnlocks(RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE)
		.find(entry => entry.recipe.id === recipe.id)?.requiredProgress;
	const requiredMissions = RecipeDiscoveryService.getProgressionUnlocks(RecipeDiscoverySource.CAMPAIGN_MILESTONE)
		.find(entry => entry.recipe.id === recipe.id)?.requiredProgress;
	if (requiredLevel && requiredMissions) {
		return {
			source: REMEDY_SOURCES.RECIPE_PROGRESSION,
			progression: {
				requiredLevel, requiredMissions
			}
		};
	}
	return { source: REMEDY_SOURCES.RECIPE_UNKNOWN };
}

export async function getCookedRemedySource(player: Player, remedy: CookedRemedy): Promise<RecipeHint> {
	const location = await getCookedRemedyLocation(player, remedy);
	if (location.availability === COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN && location.learnedAtCookingLevel === undefined) {
		return adventureRecipeHint(location.potionId);
	}
	return location.learnedAtCookingLevel === undefined
		? { source: SOURCE_OF_COOKED_REMEDY_AVAILABILITY[location.availability] }
		: {
			source: REMEDY_SOURCES.RECIPE_AT_COOKING_LEVEL,
			cookingLevel: location.learnedAtCookingLevel
		};
}

/**
 * When the beds or the meals can be taken again, undefined when they already can
 */
function availableAtOf(nextAvailableAt: number | null, date: Date): Pick<RemedyAvailability, "availableAt"> {
	// Stryker disable next-line ConditionalExpression: a null date is never after another one, the check only narrows the type
	return nextAvailableAt !== null && nextAvailableAt > date.valueOf() ? { availableAt: nextAvailableAt } : {};
}

/**
 * Where the player finds each remedy that is not cooked
 */
const OTHER_REMEDY_AVAILABILITIES: Readonly<Record<OtherRemedy, (context: RemedyContext) => Omit<RemedyAvailability, "remedy">>> = {
	[ALTERATION_REMEDIES.BED]: context => ({
		source: context.isAtCityInn ? REMEDY_SOURCES.CITY_INN : REMEDY_SOURCES.ANY_INN,
		...availableAtOf(getNextBedAvailableAt(context.player.lastBedUsedAt, context.date), context.date)
	}),
	[ALTERATION_REMEDIES.MEAL]: context => ({
		source: context.isAtCityInn ? REMEDY_SOURCES.CITY_INN : REMEDY_SOURCES.ANY_INN_MEAL,
		...availableAtOf(context.player.lastMealAt ? context.player.lastMealAt.valueOf() + PlayersConstants.MEAL_COOLDOWN : null, context.date)
	}),
	[ALTERATION_REMEDIES.SLEEP]: () => ({ source: REMEDY_SOURCES.SLEEP }),
	[ALTERATION_REMEDIES.CITY_ARRIVAL]: () => ({ source: REMEDY_SOURCES.CITY_ARRIVAL }),
	[ALTERATION_REMEDIES.GUILD_BONUS]: () => ({ source: REMEDY_SOURCES.GUILD_BONUS })
};

async function getRemedyAvailability(remedy: AlterationRemedy, context: RemedyContext): Promise<RemedyAvailability> {
	if (isCookedRemedy(remedy)) {
		return {
			remedy,
			...await getCookedRemedySource(context.player, remedy)
		};
	}
	return {
		remedy,
		...OTHER_REMEDY_AVAILABILITIES[remedy](context)
	};
}

/**
 * Whether the player stays in a city with an inn, where the beds and the meals are at hand
 */
function isAtCityInn(player: Player): boolean {
	const destinationId = player.getDestinationId();
	const city = destinationId === null ? undefined : CityDataController.instance.getCityByMapId(destinationId);
	return player.insideCity && (city?.inns.length ?? 0) > 0;
}

/**
 * The remedies of the affection the player can reach: those curing every affection need a guild
 */
function remediesOf(player: Player, affection: Effect): AlterationRemedy[] {
	return [
		...affection.remedies,
		...player.guildId && !affection.isBeneficial ? AlterationConstants.REMEDIES_CURING_EVERY_AFFECTION : []
	];
}

/**
 * What the affection does, told on its sheet, the effects inherited from a replaced fusion included. An affection only
 * waiting for its trigger refuses no command anymore, see findBlockingAlteration
 */
function shownEffectsOf(player: Player, affection: Effect, date: Date): ShownAffectionEffect[] {
	const effects = player.getAffectionEffects(date) ?? affection.effects;
	const overEffects = new Set<ShownAffectionEffect>();
	if (player.affectionRemainingTime(date) <= 0) {
		Object.values(AFFECTION_BLOCKING_FLAGS).forEach(flag => overEffects.add(flag));
	}
	if (hasEatenRationDuringAffection(player)) {
		overEffects.add("hungry");
	}
	return SHOWN_AFFECTION_EFFECTS.filter(effect => effects[effect] && !overEffects.has(effect));
}

/**
 * The fusions whose effects the affection of the player kept, absent when there are none
 * @param player
 */
export function inheritedFromData(player: Player): { inheritedFrom?: string[] } {
	const inheritedFrom = player.getAffectionInheritance().map(fusion => fusion.id);
	return inheritedFrom.length > 0 ? { inheritedFrom } : {};
}

export function pendingTriggerData(player: Player, affection: Effect): Pick<AffectionSheet, "pendingTrigger"> {
	return player.affectionLastsUntilTrigger ? { pendingTrigger: affection.minimumDurationTrigger } : {};
}

/**
 * The affection of the player and the time it still has to last. The one of a player down is frozen since their death,
 * see /respawn
 * @param player
 */
export function buildCurrentAffectionData(player: Player): CommandProfilePacketRes["playerData"]["affection"] {
	const date = player.getDeathDate() ?? new Date();
	const affection = player.getAffection(date);
	return affection
		? {
			id: affection.id,
			timeLeft: player.affectionRemainingTime(date),
			...pendingTriggerData(player, affection)
		}
		: undefined;
}

/**
 * The sheet of the affection of the player while it lasts, null without one: what it does, until when, and where to find
 * each of its remedies from where the player is
 * @param player
 * @param date
 */
export async function buildAffectionSheet(player: Player, date = new Date()): Promise<AffectionSheet | null> {
	const affection = player.getAffection(date);
	if (!affection) {
		return null;
	}
	const context: RemedyContext = {
		player,
		date,
		isAtCityInn: isAtCityInn(player)
	};
	const remedies: RemedyAvailability[] = [];
	for (const remedy of remediesOf(player, affection)) {
		remedies.push(await getRemedyAvailability(remedy, context));
	}
	return {
		affectionId: affection.id,
		endTime: player.affectionEndDate?.valueOf() ?? date.valueOf(),
		...pendingTriggerData(player, affection),
		effects: shownEffectsOf(player, affection, date),
		...inheritedFromData(player),
		remedies
	};
}

type AffectionSnapshot = Pick<AffectionSheet, "affectionId" | "endTime">;

function unchangedAffection(player: Player, previous: AffectionSnapshot | null): boolean {
	if (!previous || previous.affectionId !== player.affectionId) {
		return false;
	}
	return previous.endTime >= (player.affectionEndDate?.valueOf() ?? 0);
}

export function snapshotAffection(player: Player, date = new Date()): AffectionSnapshot | null {
	if (!player.affectionEndDate || !player.getAffection(date)) {
		return null;
	}
	return {
		affectionId: player.affectionId,
		endTime: player.affectionEndDate.valueOf()
	};
}

/**
 * Describe the actual affection left after application, including fusions and prolongations.
 * @param player
 * @param alteration - The alteration just applied
 * @param previous - The active affection just before the application
 */
export async function buildAffectionNotice(player: Player, alteration: Effect, previous: AffectionSnapshot | null): Promise<PlayerAffectionFallenPacket | undefined> {
	if (!alteration.isAffection() || unchangedAffection(player, previous)) {
		return undefined;
	}
	const date = new Date();
	const sheet = await buildAffectionSheet(player, date);
	if (!sheet) {
		return undefined;
	}
	const activity = player.getActivity(date);
	return makePacket(PlayerAffectionFallenPacket, {
		keycloakId: player.keycloakId,
		...previous ? { previousAffectionId: previous.affectionId } : {},
		...activity.isActivity()
			? {
				activity: {
					id: activity.id, endTime: player.effectEndDate.valueOf()
				}
			}
			: {},
		sheet
	});
}

export async function tellFallenAffection(player: Player, alteration: Effect, response: CrowniclesPacket[], previous: AffectionSnapshot | null): Promise<void> {
	const notice = await buildAffectionNotice(player, alteration, previous);
	if (notice) {
		response.push(notice);
	}
}
