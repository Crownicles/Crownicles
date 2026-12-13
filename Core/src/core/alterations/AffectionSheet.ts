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
import { getNextBedAvailableAt } from "../utils/BedUtils";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { getCookedRemedyLocation } from "./CookedRemedies";
import { AffectionEffects } from "../../../../Lib/src/types/AlterationTypes";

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

/**
 * Where the player finds a cooked remedy: in the inventory, to cook with a known recipe, at the cooking level teaching
 * its recipe, or not yet
 */
export async function getCookedRemedySource(player: Player, remedy: CookedRemedy): Promise<Pick<RemedyAvailability, "source" | "cookingLevel">> {
	const location = await getCookedRemedyLocation(player, remedy);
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

function innSource(context: RemedyContext): RemedySource {
	return context.isAtCityInn ? REMEDY_SOURCES.CITY_INN : REMEDY_SOURCES.ANY_INN;
}

/**
 * Where the player finds each remedy that is not cooked
 */
const OTHER_REMEDY_AVAILABILITIES: Readonly<Record<OtherRemedy, (context: RemedyContext) => Omit<RemedyAvailability, "remedy">>> = {
	[ALTERATION_REMEDIES.BED]: context => ({
		source: innSource(context),
		...availableAtOf(getNextBedAvailableAt(context.player.lastBedUsedAt, context.date), context.date)
	}),
	[ALTERATION_REMEDIES.MEAL]: context => ({
		source: innSource(context),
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
		...player.guildId ? AlterationConstants.REMEDIES_CURING_EVERY_AFFECTION : []
	];
}

/**
 * What the affection does, told on its sheet, the effects inherited from a replaced fusion included
 */
function shownEffectsOf(effects: AffectionEffects): ShownAffectionEffect[] {
	return SHOWN_AFFECTION_EFFECTS.filter(effect => Boolean(effects[effect]));
}

/**
 * The fusions whose effects the affection of the player kept, absent when there are none
 * @param player
 */
export function inheritedFromData(player: Player): { inheritedFrom?: string[] } {
	const inheritedFrom = player.getAffectionInheritance().map(fusion => fusion.id);
	return inheritedFrom.length > 0 ? { inheritedFrom } : {};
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
		effects: shownEffectsOf(player.getAffectionEffects(date) ?? affection.effects),
		...inheritedFromData(player),
		remedies
	};
}

/**
 * Tell the player the affection that just fell on them, with its sheet: what it does, until when, how to cure it. Called
 * in the response of the player right after an alteration is applied to them; nothing is told for an activity. With a
 * second affection, the sheet is the one of the affection the player keeps
 * @param player
 * @param alteration - The alteration just applied
 * @param response
 */
export async function tellFallenAffection(player: Player, alteration: Effect, response: CrowniclesPacket[]): Promise<void> {
	if (!alteration.isAffection()) {
		return;
	}
	const sheet = await buildAffectionSheet(player);
	if (sheet) {
		response.push(makePacket(PlayerAffectionFallenPacket, {
			keycloakId: player.keycloakId,
			sheet
		}));
	}
}
