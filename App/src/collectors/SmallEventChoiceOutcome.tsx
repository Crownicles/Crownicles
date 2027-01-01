import {
	ReactNode, useMemo
} from "react";
import {
	SmallEventChoiceResult, SmallEventChoiceResultRes
} from "ws-packets/src/fromServer/smallEvents/SmallEventChoiceResultRes";
import { RecipeDisplay } from "ws-packets/src/objects/RecipeDisplay";
import { AppIcons } from "@/src/AppIcons";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import {
	AMOUNT_UNITS, formatSignedNumber
} from "@/src/display/Amounts";
import { extraDamageStory } from "@/src/display/Affections";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import {
	amountEffect, gainEffect, infoEffect, lossEffect, lostAmountEffect, presentEffects
} from "@/src/display/OutcomeEffects";
import { petShortField } from "@/src/display/PetDisplay";
import {
	materialName, plantName
} from "@/src/display/Resources";
import {
	anySmallEventText, gearParams, Sceneries, smallEventIntro, withKarmaTrend
} from "@/src/display/SmallEventTexts";
import type { Effect } from "@/src/design/Sections";
import { i18n } from "@/src/translations/i18n";
import {
	joinLines, joinParagraphs
} from "@/src/display/Paragraphs";

/**
 * What a small event the player answered came to, told with the very sentences Discord posts, then
 * summed up as the changes it made.
 */

type Result<Event extends SmallEventChoiceResult["event"]> = Extract<SmallEventChoiceResult, { event: Event }>;
type OutcomeDetails = {
	story: string; effects: Effect[]; icon?: string;
};

const UNITS = {
	score: "score", xp: "xp", time: "time", lostHealth: "lostHealth", lostMoney: "lostMoney"
} as const;

/** Some small events wear an emoji filed under another name than their result. */
const EVENT_ICON_KEYS: Partial<Record<SmallEventChoiceResult["event"], string>> = {
	interactPoor: "interactOtherPlayers",
	arenaVeteranDuel: "arenaVeteran",
	pveIsland: "goToPVEIsland",
	epicShop: "epicItemShop"
};

/** Recipes are sold by the farmer or by Gaspard-Jo, whose own small event lends the emoji. */
const RECIPE_SHOP_ICON_KEYS = {
	farmer: "farmer", gaspardJo: "ultimateFoodMerchant"
} as const;

function t(key: string, options: Record<string, unknown> = {}): string {
	return i18n.t(`smallEvents:${key}`, options);
}

function any(sceneries: Sceneries, key: string, options: Record<string, unknown> = {}): string {
	return anySmallEventText(key, sceneries, options);
}

function sexContext(isFemale: boolean): string {
	return isFemale ? "female" : "male";
}

function icon(path: string): string {
	return AppIcons.getIconOrNull(path) ?? "";
}

function label(key: string): string {
	return i18n.t(`app:adventure.choiceResults.fields.${key}`);
}

function pointsEffect(points: number): Effect | null {
	return amountEffect(i18n.t("app:adventure.event.fields.points"), points, { gain: UNITS.score });
}

function timeLostEffect(minutes: number): Effect | null {
	return minutes > 0 ? lossEffect(i18n.t("app:adventure.event.fields.timeLost"), formatDurationMinutes(minutes), { unit: UNITS.time }) : null;
}

function altarBonusTexts(result: Result<"altar"> & { outcome: "contributed" }, sceneries: Sceneries): (string | null)[] {
	return [
		result.bonusGems > 0
			? any(sceneries, "altar.bonusGems", {
				gems: result.bonusGems, gemEmote: icon("unitValues.gem")
			})
			: null,
		result.bonusItemGiven ? any(sceneries, "altar.bonusItem") : null,
		result.badgeAwarded ? t("altar.badgeAwarded") : null
	];
}

function altarStory(result: Result<"altar">, sceneries: Sceneries): string {
	const params = {
		amount: result.amount, moneyEmote: icon("unitValues.money"), poolAmount: result.current, poolThreshold: result.threshold
	};
	if (result.outcome === "notContributed") {
		return any(sceneries, `altar.${result.canAfford ? "refused" : "notEnoughMoney"}`, params);
	}
	return joinParagraphs([
		any(sceneries, `altar.${result.blessingTriggered ? "blessingTriggered" : "contributed"}`, {
			...params,
			blessingType: result.blessingTriggered ? i18n.t(`bot:blessingNames.${result.blessingType}`) : ""
		}) + (result.stonesVibrating ? t("altar.vibrationContribution") : ""),
		...altarBonusTexts(result, sceneries)
	]);
}

function altarEffects(result: Result<"altar">): Effect[] {
	if (result.outcome === "notContributed") {
		return [];
	}
	return presentEffects([
		lostAmountEffect(label("contribution"), result.amount, UNITS.lostMoney),
		amountEffect(label("gems"), result.bonusGems, { gain: AMOUNT_UNITS.GEM }),
		result.blessingTriggered ? gainEffect(label("blessing"), i18n.t(`bot:blessingNames.${result.blessingType}`), { emoji: AppIcons.getIcon("announcements.blessing") }) : null,
		result.bonusItemGiven ? gainEffect(label("bonusItem"), i18n.t("app:common.yes")) : null,
		result.badgeAwarded ? gainEffect(label("badge"), i18n.t("app:common.yes")) : null,
		infoEffect(label("pool"), i18n.t("app:profile.formats.progress", {
			value: result.current, max: result.threshold
		}), { unit: AMOUNT_UNITS.MONEY })
	]);
}

/** The equipment of the player, for the two encounters whose stories tell it. */
type Gear = SmallEventChoiceResultRes["gear"];

function badPetDetails(result: Result<"badPet">, sceneries: Sceneries, gear: Gear): OutcomeDetails {
	return {
		story: any(sceneries, `badPet.outcomes.${result.actionId}.${result.loveLost === 0 ? "success" : "fail"}`, {
			pet: petShortField({
				typeId: result.petId, sex: result.sex, ...result.petNickname ? { nickname: result.petNickname } : {}
			}),
			context: sexContext(result.sex === "f"),
			...gearParams(gear)
		}),
		effects: result.loveLost > 0
			? [lossEffect(i18n.t("app:expedition.love"), formatSignedNumber(-result.loveLost), { emoji: AppIcons.getIcon("expedition.disliked") })]
			: []
	};
}

function cartStoryKey(result: Result<"cart">): string {
	if (result.accepted && !result.canAfford) {
		return "notEnoughMoney";
	}
	if (!result.accepted) {
		return "travelRefused";
	}
	if (result.isScam) {
		return "scamTravelDone";
	}
	return result.isDisplayed ? "normalTravelDone" : "unknownDestinationTravelDone";
}

function cartDetails(result: Result<"cart">, sceneries: Sceneries): OutcomeDetails {
	const story = cartStoryKey(result);
	return {
		story: any(sceneries, `cart.${story}`),
		effects: presentEffects([
			pointsEffect(result.pointsWon),
			result.price ? lossEffect(i18n.t("app:collector.cart.paid"), formatSignedNumber(-result.price), { unit: UNITS.lostMoney }) : null,
			result.arrivalMapId === undefined
				? null
				: infoEffect(i18n.t("app:collector.cart.arrival"), i18n.t(`models:map_locations.${result.arrivalMapId}.name`))
		])
	};
}

function fightPetDetails(result: Result<"fightPet">, sceneries: Sceneries, gear: Gear): OutcomeDetails {
	const success = result.outcome === "success";
	return {
		story: t(`fightPet.fightPetActions.${result.actionId}.${success ? "success" : "failure"}`, {
			context: sexContext(result.isFemale), ...gearParams(gear)
		})
			+ (success ? t("fightPet.rageUpFormat", { rageUpDescription: any(sceneries, "fightPet.rageUpDescriptions") }) : ""),
		effects: []
	};
}

type GardenerConsolation = Result<"gardener">["consolation"];

/** What the gardener gives when he cannot hand over the next seed. */
function consolationStory(consolation: GardenerConsolation, sceneries: Sceneries): string | null {
	if (!consolation) {
		return null;
	}
	return "materialId" in consolation
		? any(sceneries, "gardener.rewards.consolation.material", { materialId: consolation.materialId })
		: joinParagraphs([
			any(sceneries, "gardener.rewards.consolation.plant", { plantId: consolation.plantId }),
			consolation.sentToHomeStorage && t("gardener.rewards.plantSentToHomeStorage")
		]);
}

function consolationEffect(consolation: GardenerConsolation): Effect | null {
	if (!consolation) {
		return null;
	}
	return "materialId" in consolation
		? gainEffect(label("material"), materialName(consolation.materialId))
		: gainEffect(label("plant"), plantName(consolation.plantId));
}

const GARDENER_REWARDS: Record<string, (result: Result<"gardener">, sceneries: Sceneries) => string> = {
	seed: (result, sceneries) => any(sceneries, `gardener.rewards.seed.${result.conditionKey}`, { cost: result.cost }),
	advice: (result, sceneries) => joinParagraphs([
		any(sceneries, `gardener.rewards.advice.${result.conditionKey}`, {
			...result.requiredLevel === undefined ? {} : { level: result.requiredLevel },
			...result.requiredMoney === undefined ? {} : { cost: result.requiredMoney },
			...result.innNightHours === undefined ? {} : { innNightHours: result.innNightHours }
		}),
		consolationStory(result.consolation, sceneries)
	]),
	plant: (result, sceneries) => joinParagraphs([
		any(sceneries, "gardener.rewards.plant", { plantId: result.plantId }),
		result.sentToHomeStorage && t("gardener.rewards.plantSentToHomeStorage")
	]),
	material: (result, sceneries) => any(sceneries, "gardener.rewards.material", { materialId: result.materialId })
};

/** A seed is still to be planted: named after its plant alone, it would read as the plant itself. */
function gardenerPlantLabel(result: Result<"gardener">): string {
	return result.interactionName === "seed" ? i18n.t("app:inventory.seed") : label("plant");
}

function gardenerDetails(result: Result<"gardener">, sceneries: Sceneries): OutcomeDetails {
	const story = result.isFirstEncounter === undefined
		? ""
		: smallEventIntro(sceneries) + any(sceneries, `gardener.stories.${result.isFirstEncounter ? "first" : "recurring"}`);
	return {
		story: story + (GARDENER_REWARDS[result.interactionName]?.(result, sceneries) ?? ""),
		effects: presentEffects([
			result.plantId > 0 && result.interactionName !== "advice" ? gainEffect(gardenerPlantLabel(result), plantName(result.plantId)) : null,
			result.materialId > 0 ? gainEffect(label("material"), materialName(result.materialId)) : null,
			consolationEffect(result.consolation),
			lostAmountEffect(label("cost"), result.cost, UNITS.lostMoney)
		])
	};
}

function pveIslandDetails(result: Result<"pveIsland">): OutcomeDetails {
	if (result.outcome === "notEnoughGems") {
		return {
			story: t("goToPVEIsland.notEnoughGems"), effects: []
		};
	}
	return {
		// The points have their own row under the story.
		story: t(`goToPVEIsland.endStoryAccept${result.alone ? "" : "WithMember"}`, { gainScore: "" }).trimStart(),
		effects: presentEffects([pointsEffect(result.pointsWon)])
	};
}

function gobletMalusEffect(result: Result<"goblets">): Effect | null {
	if (result.malus === "life") {
		return lostAmountEffect(label("health"), result.value, UNITS.lostHealth);
	}
	if (result.malus === "time") {
		return timeLostEffect(result.value);
	}
	return null;
}

function gobletsDetails(result: Result<"goblets">): OutcomeDetails {
	return {
		story: joinParagraphs([
			t(`gobletsGame.results.${result.malus}`, {
				quantity: result.malus === "time" ? formatDurationMinutes(result.value) : result.value,
				goblet: result.goblet
			}),
			extraDamageStory(result.extraDamage)
		]),
		effects: presentEffects([gobletMalusEffect(result)]),
		icon: icon(`goblets.${result.goblet}`)
	};
}

function limogesOutcome(result: Result<"limoges">, sceneries: Sceneries): string {
	if (result.outcome === "success") {
		return any(sceneries, "limoges.successStories", {
			experience: result.reward?.experience, score: result.reward?.score
		});
	}
	if (!result.penalty) {
		return any(sceneries, "limoges.failureFallback");
	}
	return t(`limoges.penalties.${result.penalty.type}`, {
		amount: result.penalty.amount,
		amountDisplay: result.penalty.type === "time" ? formatDurationMinutes(result.penalty.amount) : result.penalty.amount
	});
}

const LIMOGES_PENALTY_UNITS = {
	health: UNITS.lostHealth, money: UNITS.lostMoney, time: UNITS.time
} as const;

function limogesDetails(result: Result<"limoges">, sceneries: Sceneries): OutcomeDetails {
	const recap = t(`limoges.recap.${result.outcome}.${result.shouldHaveAccepted ? "accept" : "refuse"}`);
	return {
		story: joinParagraphs([
			recap,
			limogesOutcome(result, sceneries),
			extraDamageStory(result.extraDamage)
		]),
		effects: presentEffects([
			result.reward ? amountEffect(i18n.t("app:adventure.event.fields.experience"), result.reward.experience, { gain: UNITS.xp }) : null,
			result.reward ? pointsEffect(result.reward.score) : null,
			result.penalty?.type === "time" ? timeLostEffect(result.penalty.amount) : null,
			result.penalty && result.penalty.type !== "time" ? lostAmountEffect(label(result.penalty.type), result.penalty.amount, LIMOGES_PENALTY_UNITS[result.penalty.type]) : null
		])
	};
}

const PET_FOOD_FOUND = new Set([
	"found_by_player",
	"found_by_pet",
	"found_anyway"
]);
const PET_FOOD_SOUP_OUTCOMES = new Set([...PET_FOOD_FOUND, "pet_failed"]);
const PET_FOOD_INVESTIGATED = new Set(["found_by_player", "player_failed"]);

function petFoodLoveKey(loveChange: number): string {
	if (loveChange > 0) {
		return "plus";
	}
	return loveChange < 0 ? "minus" : "neutral";
}

function petFoodStory(result: Result<"petFood">, sceneries: Sceneries): string {
	const found = PET_FOOD_FOUND.has(result.outcome);
	const context = sexContext(result.petSex === "f");
	const outcomeKey = result.foodType === "soup" && PET_FOOD_SOUP_OUTCOMES.has(result.outcome) ? `${result.outcome}_soup` : result.outcome;
	const story = any(sceneries, `petFood.outcomes.${outcomeKey}`, {
		context,
		foodName: found ? any(sceneries, `petFood.foodNames.${result.foodType}`) : "",
		time: PET_FOOD_INVESTIGATED.has(result.outcome) && result.timeLostMinutes ? formatDurationMinutes(result.timeLostMinutes) : ""
	});
	return joinLines([story, found && t(`petFood.love.${petFoodLoveKey(result.loveChange)}`, { context })]);
}

function petFoodDetails(result: Result<"petFood">, sceneries: Sceneries): OutcomeDetails {
	return {
		story: petFoodStory(result, sceneries),
		effects: presentEffects([timeLostEffect(result.timeLostMinutes ?? 0)])
	};
}

function recipeDisplay(recipe: RecipeDisplay): string {
	return i18n.t("models:cooking.recipeDisplay", {
		recipeId: recipe.recipeId, recipeType: recipe.recipeType, level: recipe.level
	});
}

function recipeShopDetails(result: Result<"recipeShop">): OutcomeDetails {
	const shopIcon = icon(`smallEvents.${RECIPE_SHOP_ICON_KEYS[result.source]}`);
	if (result.outcome === "cannotBuy") {
		return {
			story: t("recipeShop.notEnoughMoney"), effects: [], icon: shopIcon
		};
	}
	const learnt = i18n.t("commands:report.city.homes.cooking.recipeDiscovered", { recipe: recipeDisplay(result.recipe) });
	return {
		story: `${learnt} (${result.recipeCost} ${icon("unitValues.money")})`,
		effects: presentEffects([
			gainEffect(label("recipe"), recipeDisplay(result.recipe)),
			lostAmountEffect(label("cost"), result.recipeCost, UNITS.lostMoney)
		]),
		icon: shopIcon
	};
}

const SHOP_STORY_KEYS = {
	purchased: "purchased", cannotBuy: "notEnoughMoney"
} as const;
const SHOP_NAMESPACES = {
	shop: "shop", epicShop: "epicItemShop"
} as const;

function shopDetails(result: Result<"shop" | "epicShop">, sceneries: Sceneries): OutcomeDetails {
	return {
		story: any(sceneries, `${SHOP_NAMESPACES[result.event]}.${SHOP_STORY_KEYS[result.outcome]}`), effects: []
	};
}

type DetailsBuilders = { [Event in SmallEventChoiceResult["event"]]: (result: Result<Event>, sceneries: Sceneries, gear: Gear) => OutcomeDetails };

const RESULT_DETAILS: DetailsBuilders = {
	altar: (result, sceneries) => ({
		story: altarStory(result, sceneries), effects: altarEffects(result)
	}),
	badPet: badPetDetails,
	cart: cartDetails,
	fightPet: fightPetDetails,
	gardener: gardenerDetails,
	pveIsland: pveIslandDetails,
	goblets: gobletsDetails,
	interactPoor: (_result, sceneries) => ({
		story: any(sceneries, "interactOtherPlayers.poor_give_money"), effects: []
	}),
	arenaVeteranDuel: (result, sceneries) => ({
		story: any(sceneries, `arenaVeteran.duel.${result.outcome}`), effects: []
	}),
	limoges: limogesDetails,
	petFood: petFoodDetails,
	recipeShop: recipeShopDetails,
	shop: shopDetails,
	epicShop: shopDetails
};

function resultDetails({
	result, sceneries, gear, ...change
}: SmallEventChoiceResultRes): OutcomeDetails {
	// TypeScript cannot tie the looked-up builder to the narrowed result of the same event.
	const build = RESULT_DETAILS[result.event] as (result: SmallEventChoiceResult, sceneries: Sceneries, gear: Gear) => OutcomeDetails;
	const details = build(result, sceneries, gear);
	return {
		...details, story: withKarmaTrend(details.story, change)
	};
}

export function SmallEventChoiceOutcome({
	outcome, onContinue
}: {
	outcome: SmallEventChoiceResultRes;
	onContinue: () => void;
}): ReactNode {
	const details = useMemo(() => resultDetails(outcome), [outcome]);
	const event = outcome.result.event;
	return <EventOutcomeScreen
		emoji={details.icon || (AppIcons.getIconOrNull(`smallEvents.${EVENT_ICON_KEYS[event] ?? event}`) ?? undefined)}
		story={details.story}
		effects={details.effects}
		continueLabel={i18n.t("app:adventure.smallEvent.continue")}
		onContinue={onContinue}
	/>;
}
