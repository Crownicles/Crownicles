import {
	BIG_EVENT_DATA_KINDS, BIG_EVENT_REACTION_KINDS,
	DRINK_DATA_KINDS, DRINK_REACTION_KINDS,
	EQUIP_DATA_KINDS, EQUIP_REACTION_KINDS,
	SELL_DATA_KINDS, SELL_REACTION_KINDS,
	DAILY_BONUS_DATA_KINDS, DAILY_BONUS_REACTION_KINDS,
	CLASSES_DATA_KINDS, CLASSES_REACTION_KINDS,
	DEFENSE_DATA_KINDS, DEFENSE_REACTION_KINDS,
	PET_FEED_DATA_KINDS, PET_FEED_REACTION_KINDS,
	EXPEDITION_DATA_KINDS, EXPEDITION_REACTION_KINDS,
	PET_MANAGEMENT_DATA_KINDS, PET_MANAGEMENT_REACTION_KINDS,
	GUILD_DATA_KINDS,
	FIGHT_DATA_KINDS, FIGHT_REACTION_KINDS,
	PLAYER_UTILITY_DATA_KINDS,
	GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS, REPORT_COLLECTOR_REACTION_KINDS,
	SMALL_EVENT_DATA_KINDS, SMALL_EVENT_REACTION_KINDS,
	ITEM_DATA_KINDS, ITEM_REACTION_KINDS,
	CITY_DATA_KINDS, CITY_REACTION_KINDS,
	SHOP_DATA_KINDS, SHOP_REACTION_KINDS,
	SMALL_EVENT_BAD_PET_ACTION_IDS, SMALL_EVENT_GOBLET_IDS, SMALL_EVENT_GOBLET_STRATEGIES,
	UNKNOWN_COLLECTOR_KIND,
	SmallEventBadPetActionId, SmallEventGobletId, SmallEventGobletStrategy,
	ReactionCollectorData, ReactionCollectorDataOf, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { gameRules } from "@/src/rules/GameRules";
import { Item } from "ws-packets/src/objects/Item";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { PetSex } from "ws-packets/src/objects/OwnedPet";
import { capitalized } from "@/src/display/Affections";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";
import { joinParagraphs } from "@/src/display/Paragraphs";
import { defenseStyleName } from "@/src/display/DefenseStyles";
import {
	itemTypeFromCategory
} from "@/src/display/ItemEffects";
import { randomTranslation } from "@/src/translations/RandomTranslation";
import {
	gearParams, promptText, SmallEventPrompt
} from "@/src/display/SmallEventTexts";
import { KarmaPriceReaction } from "ws-packets/src/objects/KarmaPriceReaction";
import { AppIcons } from "@/src/AppIcons";
import { shopItemName } from "@/src/collectors/ShopLabels";
import { plainStory } from "@/src/display/Markdown";
import { missionDescription } from "@/src/display/Missions";
import {
	petName, petShortField
} from "@/src/display/PetDisplay";
import { fightActionName } from "@/src/display/Fight";
import {
	biomeName, knownBiomes
} from "@/src/display/PetExpedition";
import {
	destinationDuration, destinationName
} from "@/src/display/Destinations";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { choicesMasked } from "@/src/collectors/ChoiceWarnings";
import { splitLeadingEmoji } from "@/src/design/TwemojiText";

const SEX_CONTEXTS = {
	MALE: "male",
	FEMALE: "female"
} as const;

export { isPotionCategory } from "@/src/display/ItemEffects";

const BAD_PET_ACTIONS_WITH_SEX = new Set<SmallEventBadPetActionId>([
	"intimidate",
	"flee",
	"hide",
	"protect",
	"calm",
	"imposer",
	"energize"
]);

const BAD_PET_ACTION_IDS = new Set<SmallEventBadPetActionId>(Object.values(SMALL_EVENT_BAD_PET_ACTION_IDS));

const GOBLET_STRATEGIES_BY_ID: Record<SmallEventGobletId, SmallEventGobletStrategy> = {
	[SMALL_EVENT_GOBLET_IDS.METAL]: SMALL_EVENT_GOBLET_STRATEGIES.CLASSIC,
	[SMALL_EVENT_GOBLET_IDS.BIGGEST]: SMALL_EVENT_GOBLET_STRATEGIES.SAFE,
	[SMALL_EVENT_GOBLET_IDS.SPARKLING]: SMALL_EVENT_GOBLET_STRATEGIES.RISKY,
	[SMALL_EVENT_GOBLET_IDS.CRACKED]: SMALL_EVENT_GOBLET_STRATEGIES.GAMBLER
};

type ShelterPetSelection = Extract<ReactionCollectorReaction, { data: { petEntityId: number } }>;

function shelterPetLabel(reaction: ShelterPetSelection, data: ReactionCollectorData): string {
	if (data.type !== PET_MANAGEMENT_DATA_KINDS.TRANSFER && data.type !== PET_MANAGEMENT_DATA_KINDS.FREE_SELECT) {
		return i18n.t("app:collector.unknownChoice");
	}
	const pet = data.data.shelterPets.find(entry => entry.petEntityId === reaction.data.petEntityId)?.pet ?? data.data.ownPet;
	return pet ? petName(pet) : i18n.t("app:collector.unknownChoice");
}

function cityServiceLabel(service: string): string {
	return i18n.t(`commands:report.city.shops.${service}.label`);
}

function cityReactionLabel(reaction: string): string {
	return i18n.t(`app:city.reactions.${reaction}`);
}

function sexContext(sex: PetSex): string {
	return sex === "f" ? SEX_CONTEXTS.FEMALE : SEX_CONTEXTS.MALE;
}

function withIcon(iconPath: string, label: string): string {
	const icon = AppIcons.getIconOrNull(iconPath);
	return icon ? `${icon} ${label}` : label;
}

function smallEventTitle(titleKey: string, iconPath: string): string {
	return withIcon(iconPath, i18n.t(titleKey));
}

function badPetActionTranslationKey(actionId: SmallEventBadPetActionId, sex: PetSex): string {
	const suffix = BAD_PET_ACTIONS_WITH_SEX.has(actionId) ? `_${sexContext(sex)}` : "";
	return `smallEvents:badPet.choices.${actionId}${suffix}`;
}

function isKnownGoblet(id: SmallEventGobletId | undefined, strategy?: SmallEventGobletStrategy): boolean {
	if (id === undefined || !Object.hasOwn(GOBLET_STRATEGIES_BY_ID, id)) {
		return false;
	}
	return strategy === undefined || GOBLET_STRATEGIES_BY_ID[id] === strategy;
}

/** The driver names no destination, or the affection of the player keeps them from knowing where it is. */
function cartDestinationKey({
	hiddenByAffection, isDisplayed
}: ReactionCollectorDataOf<typeof SMALL_EVENT_DATA_KINDS.CART>["data"]["displayedDestination"]): string {
	if (hiddenByAffection) {
		return "destinationHiddenByAffection";
	}
	return isDisplayed ? "knownDestination" : "unknownDestination";
}

function fightPetPrompt(collector: ReactionCollectorDataOf<typeof SMALL_EVENT_DATA_KINDS.FIGHT_PET>, prompt: SmallEventPrompt): string {
	const {
		petId, isFemale
	} = collector.data;
	const context = isFemale ? SEX_CONTEXTS.FEMALE : SEX_CONTEXTS.MALE;
	const feralPet = i18n.t("smallEvents:fightPet.customPetDisplay", {
		context,
		petId,
		petName: i18n.t(`models:pets.${petId}`, { context }),
		adjective: randomTranslation("smallEvents:fightPet.adjectives", {
			context, petId
		})
	});
	return `${promptText("intro", prompt)}${randomTranslation("smallEvents:fightPet.intro", {
		context, feralPet
	})} ${randomTranslation("smallEvents:fightPet.situation", {
		petId, ...gearParams(prompt.gear)
	})}`;
}

export function itemCategoryLabel(category: number): string {
	const type = itemTypeFromCategory(category);
	return type ? i18n.t(`items:${type}`, { count: 1 }) : i18n.t("app:collector.descriptions.unknownItem");
}

export function itemDisplayName(item: Item | ItemWithDetails): string {
	const category = "category" in item ? item.category : item.itemCategory;
	const itemType = itemTypeFromCategory(category);
	return itemType
		? i18n.t(`models:${itemType}s.${item.id}`)
		: i18n.t("app:collector.descriptions.unknownItem");
}

export function itemIconPath(item: ItemWithDetails): string | null {
	const itemType = itemTypeFromCategory(item.itemCategory);
	return itemType ? `${itemType}s.${item.id}` : null;
}

/** An item on sale and what it costs, as the wandering and the epic merchants offer it. */
type ShopOffer = {
	item: ItemWithDetails; price: number; karmaReaction?: KarmaPriceReaction;
};

/** How the merchant justifies the price they changed for what they heard of the player, if they did. */
function karmaReactionStory({
	karmaReaction, price
}: ShopOffer): string {
	return karmaReaction ? randomTranslation(`smallEvents:shop.karmaReactions.${karmaReaction}`, { price }) : "";
}

/** The wandering merchant is a man or a woman, drawn once per offer like Discord draws it once per message; the item itself is shown by the screen. */
function shopPrompt(offer: ShopOffer, prompt: SmallEventPrompt): string {
	const context = (offer.item.id + offer.price) % 2 === 0 ? "m" : "f";
	const name = randomTranslation("smallEvents:shop.names", {
		context, price: offer.price
	});
	return promptText("shop.intro", prompt, {
		context, name
	}) + karmaReactionStory(offer);
}

/** The rival is introduced only once, and only sets his condition to a player who is not wounded yet. */
function duelStory({ data }: ReactionCollectorDataOf<typeof SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL>): string {
	const {
		rivalIntroduced, alreadyWounded
	} = data;
	if (rivalIntroduced) {
		return randomTranslation(`smallEvents:arenaVeteran.duel.${alreadyWounded ? "wounded.rematch" : "rematch"}`, { level: data.monsterLevel });
	}
	return i18n.t(alreadyWounded ? "smallEvents:arenaVeteran.duel.wounded.introduction" : "smallEvents:arenaVeteran.steps.duel");
}

function eventReactionIcon(eventId: number, possibilityName: string): string | null {
	return AppIcons.getIconOrNull(`events.${eventId}.${possibilityName}`)
		?? AppIcons.getIconOrNull(`events.${eventId}.${possibilityName}.0`);
}

type DataHandler = (data: ReactionCollectorData, prompt: SmallEventPrompt) => string | undefined;
type ReactionHandler = (reaction: ReactionCollectorReaction, data: ReactionCollectorData) => string;
type ChoosableHandler = (reaction: ReactionCollectorReaction, data?: ReactionCollectorData) => boolean;

/** The emoji and the wording of a yes/no answer, for the collectors that name theirs. */
type ChoiceLabel = {
	icon: string; key: string;
};

const DEFAULT_ACCEPT_LABEL: ChoiceLabel = {
	icon: "collectors.accept", key: "app:collector.accept"
};
const DEFAULT_REFUSE_LABEL: ChoiceLabel = {
	icon: "collectors.refuse", key: "app:collector.refuse"
};

const ACCEPT_LABELS: Partial<Record<ReactionCollectorData["type"], ChoiceLabel>> = {
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: {
		icon: "collectors.accept", key: "app:collector.pveIsland.embark"
	},
	[SMALL_EVENT_DATA_KINDS.CART]: {
		icon: "cartSmallEvent.accept", key: "app:collector.cart.accept"
	},
	[SMALL_EVENT_DATA_KINDS.GARDENER]: {
		icon: "collectors.accept", key: "app:collector.gardener.accept"
	},
	[SMALL_EVENT_DATA_KINDS.LIMOGES]: {
		icon: "collectors.accept", key: "app:common.yes"
	},
	[SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL]: {
		icon: "pveFights.startFight", key: "app:adventure.pveFight.start"
	},
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: {
		icon: "pveFights.startFight", key: "app:adventure.pveFight.start"
	},
	[PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM]: {
		icon: "collectors.accept", key: "app:pet.management.confirmFree"
	}
};

const WALK_ON_LABEL: ChoiceLabel = {
	icon: "smallEvents.doNothing", key: "app:collector.shop.refuse"
};

const REFUSE_LABELS: Partial<Record<ReactionCollectorData["type"], ChoiceLabel>> = {
	[SMALL_EVENT_DATA_KINDS.ALTAR]: WALK_ON_LABEL,
	[SMALL_EVENT_DATA_KINDS.GARDENER]: WALK_ON_LABEL,
	[SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS]: WALK_ON_LABEL,
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: {
		icon: "collectors.refuse", key: "app:collector.pveIsland.continueJourney"
	},
	[SMALL_EVENT_DATA_KINDS.CART]: {
		icon: "collectors.refuse", key: "app:collector.cart.refuse"
	},
	[SMALL_EVENT_DATA_KINDS.LIMOGES]: {
		icon: "collectors.refuse", key: "app:common.no"
	},
	[SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL]: {
		icon: "pveFights.waitABit", key: "app:collector.arenaVeteranDuel.refuse"
	},
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: {
		icon: "pveFights.waitABit", key: "app:adventure.pveFight.wait"
	}
};

function choiceLabel({
	icon, key
}: ChoiceLabel): string {
	return withIcon(icon, i18n.t(key));
}

function isDataOfType<Kind extends ReactionCollectorData["type"]>(
	data: ReactionCollectorData | undefined,
	kind: Kind
): data is Extract<ReactionCollectorData, { type: Kind }> {
	return data?.type === kind;
}

function isReactionOfType<Kind extends ReactionCollectorReaction["type"]>(
	reaction: ReactionCollectorReaction,
	kind: Kind
): reaction is Extract<ReactionCollectorReaction, { type: Kind }> {
	return reaction.type === kind;
}

function makeDataHandler<Kind extends ReactionCollectorData["type"]>(
	kind: Kind,
	handler: (data: Extract<ReactionCollectorData, { type: Kind }>, prompt: SmallEventPrompt) => string | undefined
): DataHandler {
	return (data, prompt) => isDataOfType(data, kind) ? handler(data, prompt) : undefined;
}

function makeReactionHandler<Kind extends ReactionCollectorReaction["type"]>(
	kind: Kind,
	handler: (reaction: Extract<ReactionCollectorReaction, { type: Kind }>, data: ReactionCollectorData) => string
): ReactionHandler {
	return (reaction, data) => isReactionOfType(reaction, kind)
		? handler(reaction, data)
		: i18n.t("app:collector.unknownChoice");
}

function makeChoosableHandler<Kind extends ReactionCollectorReaction["type"]>(
	kind: Kind,
	handler: (reaction: Extract<ReactionCollectorReaction, { type: Kind }>, data?: ReactionCollectorData) => boolean
): ChoosableHandler {
	return (reaction, data) => isReactionOfType(reaction, kind) && handler(reaction, data);
}

const COLLECTOR_TITLE_HANDLERS: Record<ReactionCollectorData["type"], () => string> = {
	[PLAYER_UTILITY_DATA_KINDS.UNLOCK]: () => i18n.t("app:utilities.unlock"),
	[PLAYER_UTILITY_DATA_KINDS.BOAT]: () => i18n.t("app:utilities.boat"),
	[PLAYER_UTILITY_DATA_KINDS.RESPAWN]: () => i18n.t("app:death.terms.title"),
	[FIGHT_DATA_KINDS.CONFIRM]: () => i18n.t("app:arena.confirm"),
	[FIGHT_DATA_KINDS.ACTION]: () => i18n.t("app:arena.action"),
	[GUILD_DATA_KINDS.INVITE]: () => i18n.t("app:guild.invitation"),
	[GUILD_DATA_KINDS.MEMBER]: () => i18n.t("app:guild.members"),
	[GUILD_DATA_KINDS.DESCRIPTION]: () => i18n.t("app:guild.confirmDescription"),
	[GUILD_DATA_KINDS.LEAVE]: () => i18n.t("app:guild.leave"),
	[GUILD_DATA_KINDS.CREATE]: () => i18n.t("app:guild.create"),
	[PET_MANAGEMENT_DATA_KINDS.TRANSFER]: () => i18n.t("app:pet.management.transfer"),
	[PET_MANAGEMENT_DATA_KINDS.FREE_SELECT]: () => i18n.t("app:pet.management.free"),
	[PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM]: () => i18n.t("app:pet.management.free"),
	[PET_MANAGEMENT_DATA_KINDS.SELL]: () => i18n.t("app:pet.sale.title"),
	[GUILD_DATA_KINDS.REIMBURSE]: () => i18n.t("app:guildDomain.reimburse"),
	[EXPEDITION_DATA_KINDS.CHOICE]: () => i18n.t("app:expedition.titles.expeditionChoice"),
	[EXPEDITION_DATA_KINDS.PROGRESS]: () => i18n.t("app:expedition.titles.expeditionProgress"),
	[EXPEDITION_DATA_KINDS.FINISHED]: () => i18n.t("app:expedition.titles.expeditionFinished"),
	[PET_FEED_DATA_KINDS.GUILD]: () => i18n.t("app:pet.care.feed"),
	[PET_FEED_DATA_KINDS.PERSONAL]: () => i18n.t("app:pet.care.feed"),
	[CLASSES_DATA_KINDS.COLLECTOR]: () => i18n.t("app:classes.change"),
	[DEFENSE_DATA_KINDS.COLLECTOR]: () => i18n.t("app:defense.title"),
	[DAILY_BONUS_DATA_KINDS.COLLECTOR]: () => i18n.t("app:dailyBonus.title"),
	[SELL_DATA_KINDS.COLLECTOR]: () => i18n.t("app:sale.title"),
	[EQUIP_DATA_KINDS.COLLECTOR]: () => i18n.t("app:equipment.title"),
	[DRINK_DATA_KINDS.COLLECTOR]: () => i18n.t("app:collector.titles.drink"),
	[BIG_EVENT_DATA_KINDS.COLLECTOR]: () => i18n.t("app:collector.titles.bigEvent"),
	[SMALL_EVENT_DATA_KINDS.ALTAR]: () => smallEventTitle("app:collector.titles.altar", "smallEvents.altar"),
	[SMALL_EVENT_DATA_KINDS.BAD_PET]: () => smallEventTitle("app:collector.titles.badPet", "smallEvents.badPet"),
	[SMALL_EVENT_DATA_KINDS.CART]: () => smallEventTitle("app:collector.titles.cart", "smallEvents.cart"),
	[SMALL_EVENT_DATA_KINDS.FIGHT_PET]: () => smallEventTitle("app:collector.titles.fightPet", "smallEvents.fightPet"),
	[SMALL_EVENT_DATA_KINDS.GARDENER]: () => smallEventTitle("app:collector.titles.gardener", "smallEvents.gardener"),
	[SMALL_EVENT_DATA_KINDS.GOBLETS_GAME]: () => smallEventTitle("app:collector.titles.gobletsGame", "smallEvents.gobletsGame"),
	[SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS]: () => smallEventTitle("app:collector.titles.interactOtherPlayers", "smallEvents.interactOtherPlayers"),
	[SMALL_EVENT_DATA_KINDS.LIMOGES]: () => smallEventTitle("app:collector.titles.limoges", "smallEvents.limoges"),
	[SMALL_EVENT_DATA_KINDS.LOTTERY]: () => smallEventTitle("app:collector.titles.lottery", "smallEvents.lottery"),
	[SMALL_EVENT_DATA_KINDS.PET_FOOD]: () => smallEventTitle("app:collector.titles.petFood", "smallEvents.petFood"),
	[SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL]: () => smallEventTitle("app:collector.titles.arenaVeteranDuel", "smallEvents.arenaVeteran"),
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: () => smallEventTitle("app:collector.pveIsland.title", "smallEvents.goToPVEIsland"),
	[SMALL_EVENT_DATA_KINDS.SHOP]: () => smallEventTitle("app:collector.titles.shopSmallEvent", "smallEvents.shop"),
	[SMALL_EVENT_DATA_KINDS.EPIC_SHOP]: () => smallEventTitle("app:collector.titles.epicShopSmallEvent", "smallEvents.epicItemShop"),
	[SMALL_EVENT_DATA_KINDS.RECIPE_SHOP]: () => smallEventTitle("app:collector.titles.recipeShopSmallEvent", "smallEvents.recipeShop"),
	[SMALL_EVENT_DATA_KINDS.WITCH]: () => smallEventTitle("app:collector.titles.witch", "smallEvents.witch"),
	[ITEM_DATA_KINDS.CHOICE]: () => smallEventTitle("app:collector.titles.itemChoice", "collectors.warning"),
	[ITEM_DATA_KINDS.ACCEPT]: () => smallEventTitle("app:collector.titles.itemAccept", "collectors.warning"),
	[REPORT_COLLECTOR_DATA_KINDS.DESTINATION]: () => i18n.t("app:collector.titles.destination"),
	[REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS]: () => i18n.t("app:adventure.tokens.use.title"),
	[REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT]: () => i18n.t("app:adventure.tokens.merchant.title"),
	[REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL]: () => i18n.t("commands:report.reinforceSail.button"),
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: () => smallEventTitle("app:adventure.pveFight.title", "pveFights.startFight"),
	[CITY_DATA_KINDS.CITY]: () => i18n.t("app:collector.titles.city"),
	[SHOP_DATA_KINDS.COLLECTOR]: () => i18n.t("app:city.shop.title"),
	[SHOP_DATA_KINDS.SKIP_MISSION]: () => plainStory(i18n.t("commands:shop.shopItems.skipMission.name")),
	[SHOP_DATA_KINDS.BUY_SLOT]: () => plainStory(i18n.t("commands:shop.shopItems.slotExtension.name")),
	[UNKNOWN_COLLECTOR_KIND]: () => i18n.t("app:collector.titles.unknown")
};

const COLLECTOR_DESCRIPTION_HANDLERS: Record<ReactionCollectorData["type"], DataHandler> = {
	[PLAYER_UTILITY_DATA_KINDS.UNLOCK]: () => undefined,
	[PLAYER_UTILITY_DATA_KINDS.BOAT]: () => undefined,
	[PLAYER_UTILITY_DATA_KINDS.RESPAWN]: () => undefined,
	[FIGHT_DATA_KINDS.CONFIRM]: () => undefined,
	[FIGHT_DATA_KINDS.ACTION]: () => undefined,
	[GUILD_DATA_KINDS.INVITE]: () => undefined,
	[GUILD_DATA_KINDS.MEMBER]: () => undefined,
	[GUILD_DATA_KINDS.DESCRIPTION]: () => undefined,
	[GUILD_DATA_KINDS.LEAVE]: () => undefined,
	[GUILD_DATA_KINDS.CREATE]: () => undefined,
	[PET_MANAGEMENT_DATA_KINDS.TRANSFER]: () => undefined,
	[PET_MANAGEMENT_DATA_KINDS.FREE_SELECT]: () => undefined,
	[PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM]: () => undefined,
	[PET_MANAGEMENT_DATA_KINDS.SELL]: () => undefined,
	[GUILD_DATA_KINDS.REIMBURSE]: () => undefined,
	[EXPEDITION_DATA_KINDS.CHOICE]: () => undefined,
	[EXPEDITION_DATA_KINDS.PROGRESS]: () => undefined,
	[EXPEDITION_DATA_KINDS.FINISHED]: () => undefined,
	[PET_FEED_DATA_KINDS.GUILD]: () => undefined,
	[PET_FEED_DATA_KINDS.PERSONAL]: () => undefined,
	[CLASSES_DATA_KINDS.COLLECTOR]: () => undefined,
	[DEFENSE_DATA_KINDS.COLLECTOR]: () => undefined,
	[DAILY_BONUS_DATA_KINDS.COLLECTOR]: () => undefined,
	[SELL_DATA_KINDS.COLLECTOR]: () => undefined,
	[EQUIP_DATA_KINDS.COLLECTOR]: () => undefined,
	[BIG_EVENT_DATA_KINDS.COLLECTOR]: makeDataHandler(BIG_EVENT_DATA_KINDS.COLLECTOR, data =>
		i18n.t(`events:${data.data.eventId}.${data.data.introVariant ? `introVariants.${data.data.introVariant}` : "text"}`)),
	[DRINK_DATA_KINDS.COLLECTOR]: () => undefined,
	[SMALL_EVENT_DATA_KINDS.ALTAR]: makeDataHandler(SMALL_EVENT_DATA_KINDS.ALTAR, (data, prompt) => promptText("intro", prompt) + promptText("altar.intro", prompt, {
		poolAmount: data.data.poolAmount,
		poolThreshold: data.data.poolThreshold,
		moneyEmote: AppIcons.getIcon("unitValues.money")
	}) + (data.data.stonesVibrating ? i18n.t("smallEvents:altar.vibration") : "")),
	[SMALL_EVENT_DATA_KINDS.BAD_PET]: makeDataHandler(SMALL_EVENT_DATA_KINDS.BAD_PET, (data, prompt) => promptText("badPet.intro", prompt, {
		context: sexContext(data.data.sex),
		pet: petShortField({
			typeId: data.data.petId, sex: data.data.sex, ...data.data.petNickname ? { nickname: data.data.petNickname } : {}
		})
	})),
	[SMALL_EVENT_DATA_KINDS.CART]: makeDataHandler(SMALL_EVENT_DATA_KINDS.CART, (data, prompt) => promptText("intro", prompt) + promptText(
		`cart.${cartDestinationKey(data.data.displayedDestination)}`, prompt,
		{
			price: formatNumber(data.data.price),
			moneyEmote: AppIcons.getIcon("unitValues.money"),
			destination: `${AppIcons.getIconOrNull(`mapTypes.${data.data.displayedDestination.type}`) ?? ""} ${i18n.t(`models:map_locations.${data.data.displayedDestination.id}.name`)}`
		}
	)),
	[SMALL_EVENT_DATA_KINDS.FIGHT_PET]: makeDataHandler(SMALL_EVENT_DATA_KINDS.FIGHT_PET, fightPetPrompt),
	[SMALL_EVENT_DATA_KINDS.GARDENER]: makeDataHandler(SMALL_EVENT_DATA_KINDS.GARDENER, (data, prompt) => promptText("intro", prompt)
		+ promptText(`gardener.stories.${data.data.isFirstEncounter === true ? "first" : "recurring"}`, prompt)
		+ promptText("gardener.rewards.seed.paid", prompt, { cost: data.data.cost })),
	[SMALL_EVENT_DATA_KINDS.GOBLETS_GAME]: makeDataHandler(SMALL_EVENT_DATA_KINDS.GOBLETS_GAME, (_data, prompt) => promptText("intro", prompt) + i18n.t("smallEvents:gobletsGame.intro")),
	[SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS]: makeDataHandler(SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS, (data, prompt) => promptText("interactOtherPlayers.poor", prompt, {
		playerDisplay: i18n.t(`smallEvents:interactOtherPlayers.playerDisplay${data.data.rank ? "Ranked" : "Unranked"}`, {
			pseudo: data.data.playerName ?? "", rank: data.data.rank
		})
	})),
	[SMALL_EVENT_DATA_KINDS.LIMOGES]: makeDataHandler(SMALL_EVENT_DATA_KINDS.LIMOGES, (data, prompt) =>
		joinParagraphs([
			`${promptText("intro", prompt)}${promptText("limoges.stories", prompt, { questionId: data.data.questionId })}`,
			data.data.choicesMasked
				? promptText("limoges.maskedQuestions", prompt, { questionId: data.data.questionId })
				: i18n.t(`smallEvents:limoges.questions.${data.data.questionId}`)
		])),
	[SMALL_EVENT_DATA_KINDS.LOTTERY]: () => i18n.t("smallEvents:lottery.intro"),
	[SMALL_EVENT_DATA_KINDS.PET_FOOD]: makeDataHandler(SMALL_EVENT_DATA_KINDS.PET_FOOD, (data, prompt) => promptText(`petFood.intro.${data.data.foodType}`, prompt, { context: sexContext(data.data.petSex) })),
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: makeDataHandler(SMALL_EVENT_DATA_KINDS.PVE_ISLAND, (data, prompt) => joinParagraphs([
		`${promptText("intro", prompt)}${promptText("goToPVEIsland.stories", prompt, {
			priceText: i18n.t(`smallEvents:goToPVEIsland.price${data.data.price === 0 ? "Free" : "Money"}`, { price: data.data.price })
		})}`,
		data.data.fearAffectionId
			? i18n.t("smallEvents:goToPVEIsland.fearful", { affectionId: data.data.fearAffectionId })
			: i18n.t("smallEvents:goToPVEIsland.confirm", {
				energy: data.data.energy.current, energyMax: data.data.energy.max
			})
	])),
	[SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL]: makeDataHandler(SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL, data => joinParagraphs([
		duelStory(data),
		i18n.t("smallEvents:arenaVeteran.duel.offer", {
			monsterId: data.data.monsterId,
			level: data.data.monsterLevel,
			energy: data.data.energy.current,
			energyMax: data.data.energy.max,
			affection: fightAffection(data.data.affection, AFFECTION_PERSPECTIVES.SELF)
		})
	])),
	[SMALL_EVENT_DATA_KINDS.SHOP]: makeDataHandler(SMALL_EVENT_DATA_KINDS.SHOP, (data, prompt) => shopPrompt(data.data, prompt)),
	[SMALL_EVENT_DATA_KINDS.EPIC_SHOP]: makeDataHandler(SMALL_EVENT_DATA_KINDS.EPIC_SHOP, (data, prompt) => promptText("epicItemShop.intro", prompt, { price: data.data.price })
		+ karmaReactionStory(data.data)
		+ (data.data.tip ? ` ${i18n.t("smallEvents:epicItemShop.reductionTip")}` : "")),
	[SMALL_EVENT_DATA_KINDS.RECIPE_SHOP]: makeDataHandler(SMALL_EVENT_DATA_KINDS.RECIPE_SHOP, data => i18n.t(`smallEvents:recipeShop.offer.${data.data.source}`, {
		recipe: i18n.t("models:cooking.recipeDisplay", data.data.recipe),
		price: data.data.recipeCost
	})),
	[SMALL_EVENT_DATA_KINDS.WITCH]: makeDataHandler(SMALL_EVENT_DATA_KINDS.WITCH, (_data, prompt) => promptText("intro", prompt)
		+ promptText("witch.intro", prompt) + promptText("witch.description", prompt) + promptText("witch.situation", prompt)),
	[ITEM_DATA_KINDS.CHOICE]: () => undefined,
	[ITEM_DATA_KINDS.ACCEPT]: () => undefined,
	[REPORT_COLLECTOR_DATA_KINDS.DESTINATION]: () => i18n.t("app:collector.descriptions.destinationBiomes"),
	[REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS]: () => i18n.t("app:adventure.tokens.use.description"),
	[REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT]: () => i18n.t("app:adventure.tokens.merchant.description"),
	[REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL]: makeDataHandler(REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL, data => i18n.t(`commands:report.reinforceSail.damages.${data.data.damage}`)),
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: makeDataHandler(REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT, data => i18n.t(`models:pveMapsStory.${data.data.mapId}.${data.data.monster.id}`)),
	[CITY_DATA_KINDS.CITY]: () => undefined,
	[SHOP_DATA_KINDS.COLLECTOR]: () => i18n.t("app:city.shop.description"),
	[SHOP_DATA_KINDS.SKIP_MISSION]: () => plainStory(i18n.t("commands:shop.shopItems.skipMission.giveDesc")),
	[SHOP_DATA_KINDS.BUY_SLOT]: () => plainStory(i18n.t("commands:shop.chooseSlotIndication")),
	[UNKNOWN_COLLECTOR_KIND]: () => undefined
};

const REACTION_LABEL_HANDLERS: Record<ReactionCollectorReaction["type"], ReactionHandler> = {
	[FIGHT_REACTION_KINDS.ACTION]: makeReactionHandler(FIGHT_REACTION_KINDS.ACTION, reaction => fightActionName(reaction.data.id)),
	[PET_MANAGEMENT_REACTION_KINDS.DEPOSIT]: (_reaction, data) => i18n.t("app:pet.management.deposit", { pet: data.type === PET_MANAGEMENT_DATA_KINDS.TRANSFER && data.data.ownPet ? petName(data.data.ownPet) : "" }),
	[PET_MANAGEMENT_REACTION_KINDS.WITHDRAW]: makeReactionHandler(PET_MANAGEMENT_REACTION_KINDS.WITHDRAW, (reaction, data) => i18n.t("app:pet.management.withdraw", { pet: shelterPetLabel(reaction, data) })),
	[PET_MANAGEMENT_REACTION_KINDS.SWITCH]: makeReactionHandler(PET_MANAGEMENT_REACTION_KINDS.SWITCH, (reaction, data) => i18n.t("app:pet.management.switch", { pet: shelterPetLabel(reaction, data) })),
	[PET_MANAGEMENT_REACTION_KINDS.FREE_SELECT]: makeReactionHandler(PET_MANAGEMENT_REACTION_KINDS.FREE_SELECT, (reaction, data) => shelterPetLabel(reaction, data)),
	[EXPEDITION_REACTION_KINDS.SELECT]: () => i18n.t("app:expedition.start"),
	[EXPEDITION_REACTION_KINDS.CANCEL]: () => i18n.t("app:collector.refuse"),
	[EXPEDITION_REACTION_KINDS.RECALL]: () => i18n.t("app:expedition.recall"),
	[EXPEDITION_REACTION_KINDS.CLOSE]: () => i18n.t("app:common.back"),
	[EXPEDITION_REACTION_KINDS.CLAIM]: () => i18n.t("app:expedition.claim"),
	[PET_FEED_REACTION_KINDS.FOOD]: makeReactionHandler(PET_FEED_REACTION_KINDS.FOOD, reaction => i18n.t("app:pet.feed.food", {
		food: withIcon(`foods.${reaction.data.food}`, i18n.t(`models:foods.${reaction.data.food}`, { count: 1 })), amount: reaction.data.amount, max: reaction.data.maxAmount
	})),
	[CLASSES_REACTION_KINDS.CHOOSE]: makeReactionHandler(CLASSES_REACTION_KINDS.CHOOSE, reaction => withIcon(`classes.${reaction.data.classId}`, i18n.t(`models:classes.${reaction.data.classId}`))),
	[DAILY_BONUS_REACTION_KINDS.OBJECT]: makeReactionHandler(DAILY_BONUS_REACTION_KINDS.OBJECT, reaction => itemDisplayName(reaction.data.object)),
	[DEFENSE_REACTION_KINDS.STYLE]: makeReactionHandler(DEFENSE_REACTION_KINDS.STYLE, reaction => defenseStyleName(reaction.data.personality)),
	[SELL_REACTION_KINDS.ITEM]: makeReactionHandler(SELL_REACTION_KINDS.ITEM, reaction => itemDisplayName(reaction.data.item)),
	[EQUIP_REACTION_KINDS.CLOSE]: () => i18n.t("app:equipment.close"),
	[GENERIC_REACTION_KINDS.ACCEPT]: (_reaction, data) => choiceLabel(ACCEPT_LABELS[data.type] ?? DEFAULT_ACCEPT_LABEL),
	[GENERIC_REACTION_KINDS.REFUSE]: (_reaction, data) => choiceLabel(REFUSE_LABELS[data.type] ?? DEFAULT_REFUSE_LABEL),
	[DRINK_REACTION_KINDS.POTION]: makeReactionHandler(DRINK_REACTION_KINDS.POTION, reaction => `${AppIcons.getIcon(`potions.${reaction.data.potion.id}`)} ${i18n.t(`models:potions.${reaction.data.potion.id}`)}`),
	[BIG_EVENT_REACTION_KINDS.POSSIBILITY]: makeReactionHandler(BIG_EVENT_REACTION_KINDS.POSSIBILITY, (reaction, data) => {
		if (!isDataOfType(data, BIG_EVENT_DATA_KINDS.COLLECTOR)) {
			return i18n.t("app:collector.unknownChoice");
		}
		const icon = eventReactionIcon(data.data.eventId, reaction.data.name);
		const label = i18n.t(`events:${data.data.eventId}.possibilities.${reaction.data.name}.text`);
		return icon ? `${icon} ${label}` : label;
	}),
	[SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE]: makeReactionHandler(SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE, reaction => withIcon("altarSmallEvent.contribute", i18n.t("app:collector.choices.altarContribute", {
		amount: formatNumber(reaction.data.amount)
	}))),
	[SMALL_EVENT_REACTION_KINDS.BAD_PET]: makeReactionHandler(SMALL_EVENT_REACTION_KINDS.BAD_PET, (reaction, data) => {
		if (!isDataOfType(data, SMALL_EVENT_DATA_KINDS.BAD_PET) || !BAD_PET_ACTION_IDS.has(reaction.data.id)) {
			return i18n.t("app:collector.unknownChoice");
		}
		return withIcon(`badPetSmallEvent.${reaction.data.id}`, i18n.t(badPetActionTranslationKey(reaction.data.id, data.data.sex), {
			context: sexContext(data.data.sex)
		}));
	}),
	[SMALL_EVENT_REACTION_KINDS.FIGHT_PET]: makeReactionHandler(SMALL_EVENT_REACTION_KINDS.FIGHT_PET, reaction =>
		withIcon(`fightPetActions.${reaction.data.actionId}`, i18n.t(`smallEvents:fightPet.fightPetActions.${reaction.data.actionId}.name`))),
	[SMALL_EVENT_REACTION_KINDS.GOBLETS_GAME]: makeReactionHandler(SMALL_EVENT_REACTION_KINDS.GOBLETS_GAME, (reaction, data) => {
		if (!isDataOfType(data, SMALL_EVENT_DATA_KINDS.GOBLETS_GAME) || !isKnownGoblet(reaction.data.id, reaction.data.strategy)) {
			return i18n.t("app:collector.unknownChoice");
		}
		return withIcon(`goblets.${reaction.data.id}`, capitalized(i18n.t(`smallEvents:gobletsGame.goblets.${reaction.data.id}.name`)));
	}),
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_EASY]: () => withIcon("collectors.lottery.easy", i18n.t("app:collector.choices.lotteryEasy")),
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_MEDIUM]: () => withIcon("collectors.lottery.medium", i18n.t("app:collector.choices.lotteryMedium")),
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_HARD]: () => withIcon("collectors.lottery.hard", i18n.t("app:collector.choices.lotteryHard")),
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_INVESTIGATE]: () => withIcon("collectors.question", i18n.t("smallEvents:petFood.choices.investigate")),
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_SEND_PET]: () => withIcon("smallEvents.pet", i18n.t("smallEvents:petFood.choices.sendPet")),
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_CONTINUE]: () => withIcon("smallEvents.doNothing", i18n.t("smallEvents:petFood.choices.continue")),
	[SMALL_EVENT_REACTION_KINDS.WITCH]: makeReactionHandler(SMALL_EVENT_REACTION_KINDS.WITCH, reaction => {
		if (AppIcons.getIconOrNull(`witchSmallEvent.${reaction.data.id}`) === null) {
			return i18n.t("app:collector.unknownChoice");
		}
		return withIcon(`witchSmallEvent.${reaction.data.id}`, i18n.t(`smallEvents:witch.witchEventNames.${reaction.data.id}`));
	}),
	[ITEM_REACTION_KINDS.CHOICE_ITEM]: makeReactionHandler(ITEM_REACTION_KINDS.CHOICE_ITEM, reaction =>
		withIcon(itemIconPath(reaction.data.itemWithDetails) ?? "collectors.warning", itemDisplayName(reaction.data.itemWithDetails))),
	[ITEM_REACTION_KINDS.CHOICE_DRINK_POTION]: () => withIcon("collectors.accept", i18n.t("app:collector.choices.drinkPotion")),
	[ITEM_REACTION_KINDS.CHOICE_REFUSE]: () => withIcon("collectors.refuse", i18n.t("app:collector.refuse")),
	[ITEM_REACTION_KINDS.ACCEPT_DRINK_POTION]: () => withIcon("collectors.accept", i18n.t("app:collector.choices.drinkPotion")),
	[REPORT_COLLECTOR_REACTION_KINDS.DESTINATION]: makeReactionHandler(REPORT_COLLECTOR_REACTION_KINDS.DESTINATION, reaction => {
		const icon = AppIcons.getIconOrNull(`mapTypes.${reaction.data.mapTypeId}`);
		const destination = destinationName(reaction.data);
		const biomes = knownBiomes(reaction.data.biomes);
		return i18n.t(`app:collector.choices.${biomes.length > 0 ? "destinationBiomes" : "destination"}`, {
			destination: icon ? `${icon} ${destination}` : destination,
			duration: destinationDuration(reaction.data),
			biomes: biomes.map(biomeName).join(", ")
		});
	}),
	[REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY]: () => withIcon("mapTypes.ci", i18n.t("app:collector.choices.stayInCity")),
	[REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY]: makeReactionHandler(REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY, (reaction, data) => {
		if (!isDataOfType(data, REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT)) {
			return i18n.t("app:collector.unknownChoice");
		}
		const { amount } = reaction.data;
		const price = amount * data.data.pricePerToken;
		return i18n.t(amount === 1 ? "app:adventure.tokens.merchant.buyOne" : "app:adventure.tokens.merchant.buyMany", {
			amount, price
		});
	}),
	[SHOP_REACTION_KINDS.ITEM]: makeReactionHandler(SHOP_REACTION_KINDS.ITEM, (reaction, data) => {
		if (!isDataOfType(data, SHOP_DATA_KINDS.COLLECTOR)) {
			return i18n.t("app:collector.unknownChoice");
		}
		return i18n.t("app:city.shop.item", {
			item: shopItemName({ shopItemId: reaction.data.shopItemId }),
			amount: reaction.data.amount,
			price: reaction.data.price,
			currency: AppIcons.getIcon(`unitValues.${data.data.currency}`)
		});
	}),
	[SHOP_REACTION_KINDS.CLOSE]: () => withIcon("collectors.refuse", i18n.t("app:city.shop.close")),
	[SHOP_REACTION_KINDS.SKIP_MISSION_ENTRY]: makeReactionHandler(SHOP_REACTION_KINDS.SKIP_MISSION_ENTRY, reaction =>
		plainStory(missionDescription(reaction.data.mission, Date.now()))),
	[SHOP_REACTION_KINDS.BUY_SLOT_CATEGORY]: makeReactionHandler(SHOP_REACTION_KINDS.BUY_SLOT_CATEGORY, reaction =>
		withIcon(`itemKinds.${reaction.data.categoryId}`, plainStory(i18n.t(`commands:shop.slotCategoriesKind.${reaction.data.categoryId}`)))),
	[CITY_REACTION_KINDS.EXIT]: makeReactionHandler(CITY_REACTION_KINDS.EXIT, () => withIcon("other.walking", i18n.t("commands:report.city.reactions.exit.label"))),
	[CITY_REACTION_KINDS.INN_MEAL]: makeReactionHandler(CITY_REACTION_KINDS.INN_MEAL, reaction => `${withIcon(`meals.${reaction.data.mealId}`, i18n.t(`commands:report.city.inns.meals.${reaction.data.mealId}`))} · ${i18n.t("commands:report.city.inns.mealDescription", reaction.data)}`),
	[CITY_REACTION_KINDS.INN_ROOM]: makeReactionHandler(CITY_REACTION_KINDS.INN_ROOM, reaction => `${withIcon(`rooms.${reaction.data.roomId}`, i18n.t(`commands:report.city.inns.rooms.${reaction.data.roomId}`))} · ${i18n.t("commands:report.city.inns.roomDescription", reaction.data)}`),
	[CITY_REACTION_KINDS.ENCHANT]: makeReactionHandler(CITY_REACTION_KINDS.ENCHANT, () => cityReactionLabel("enchant")),
	[CITY_REACTION_KINDS.ENCHANTER_DISENCHANT]: makeReactionHandler(CITY_REACTION_KINDS.ENCHANTER_DISENCHANT, () => cityReactionLabel("enchanterDisenchant")),
	[CITY_REACTION_KINDS.SHOP]: makeReactionHandler(CITY_REACTION_KINDS.SHOP, reaction => withIcon(`city.shops.${reaction.data.shopId}`, cityServiceLabel(reaction.data.shopId))),
	[CITY_REACTION_KINDS.BUY_HOME]: makeReactionHandler(CITY_REACTION_KINDS.BUY_HOME, () => cityReactionLabel("buyHome")),
	[CITY_REACTION_KINDS.UPGRADE_HOME]: makeReactionHandler(CITY_REACTION_KINDS.UPGRADE_HOME, () => cityReactionLabel("upgradeHome")),
	[CITY_REACTION_KINDS.MOVE_HOME]: makeReactionHandler(CITY_REACTION_KINDS.MOVE_HOME, () => cityReactionLabel("moveHome")),
	[CITY_REACTION_KINDS.HOME_MENU]: makeReactionHandler(CITY_REACTION_KINDS.HOME_MENU, () => cityReactionLabel("home")),
	[CITY_REACTION_KINDS.HOME_BED]: makeReactionHandler(CITY_REACTION_KINDS.HOME_BED, () => cityReactionLabel("bed")),
	[CITY_REACTION_KINDS.HOME_CHEST_CLOSE]: makeReactionHandler(CITY_REACTION_KINDS.HOME_CHEST_CLOSE, () => cityReactionLabel("closeChest")),
	[CITY_REACTION_KINDS.UPGRADE_ITEM]: makeReactionHandler(CITY_REACTION_KINDS.UPGRADE_ITEM, () => cityReactionLabel("upgradeItem")),
	[CITY_REACTION_KINDS.BLACKSMITH_MENU]: makeReactionHandler(CITY_REACTION_KINDS.BLACKSMITH_MENU, () => cityReactionLabel("blacksmith")),
	[CITY_REACTION_KINDS.BLACKSMITH_UPGRADE]: makeReactionHandler(CITY_REACTION_KINDS.BLACKSMITH_UPGRADE, reaction => i18n.t("app:city.reactions.blacksmithUpgrade", { buyMaterials: reaction.data.buyMaterials })),
	[CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER]: makeReactionHandler(CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER, () => cityReactionLabel("enchantmentTransfer")),
	[CITY_REACTION_KINDS.SCRAP_DEALER_MENU]: makeReactionHandler(CITY_REACTION_KINDS.SCRAP_DEALER_MENU, () => cityReactionLabel("scrapDealer")),
	[CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE]: makeReactionHandler(CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE, () => cityReactionLabel("recycle")),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_MENU]: makeReactionHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_MENU, () => cityReactionLabel("royalBlacksmith")),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE]: makeReactionHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE, () => i18n.t("app:city.reactions.royalBlacksmithUpgrade", { level: gameRules().royalBlacksmithItemLevel })),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING]: makeReactionHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING, () => cityReactionLabel("veilSetting")),
	[CITY_REACTION_KINDS.DOCTOR]: makeReactionHandler(CITY_REACTION_KINDS.DOCTOR, () => cityReactionLabel("doctor")),
	[CITY_REACTION_KINDS.NOTARY_REPAY_DEBT]: makeReactionHandler(CITY_REACTION_KINDS.NOTARY_REPAY_DEBT, () => cityReactionLabel("repayDebt")),
	[CITY_REACTION_KINDS.GARDEN_HARVEST]: makeReactionHandler(CITY_REACTION_KINDS.GARDEN_HARVEST, () => cityReactionLabel("gardenHarvest")),
	[CITY_REACTION_KINDS.GARDEN_WATER]: makeReactionHandler(CITY_REACTION_KINDS.GARDEN_WATER, () => cityReactionLabel("gardenWater")),
	[CITY_REACTION_KINDS.GARDEN_COMPOST]: makeReactionHandler(CITY_REACTION_KINDS.GARDEN_COMPOST, reaction => i18n.t("app:city.reactions.gardenCompost", reaction.data)),
	[CITY_REACTION_KINDS.GUILD_DOMAIN_MENU]: makeReactionHandler(CITY_REACTION_KINDS.GUILD_DOMAIN_MENU, () => cityReactionLabel("guildDomain")),
	[CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]: makeReactionHandler(CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY, () => cityReactionLabel("guildNotary")),
	[CITY_REACTION_KINDS.APARTMENT_BUY]: makeReactionHandler(CITY_REACTION_KINDS.APARTMENT_BUY, () => cityReactionLabel("apartmentBuy")),
	[CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT]: makeReactionHandler(CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT, () => cityReactionLabel("claimRent")),
	[UNKNOWN_COLLECTOR_KIND]: () => i18n.t("app:collector.unknownChoice")
};

const CHOOSABLE_HANDLERS: Record<ReactionCollectorReaction["type"], ChoosableHandler> = {
	[FIGHT_REACTION_KINDS.ACTION]: (_reaction, data) => isDataOfType(data, FIGHT_DATA_KINDS.ACTION),
	[PET_MANAGEMENT_REACTION_KINDS.DEPOSIT]: (_reaction, data) => isDataOfType(data, PET_MANAGEMENT_DATA_KINDS.TRANSFER),
	[PET_MANAGEMENT_REACTION_KINDS.WITHDRAW]: (_reaction, data) => isDataOfType(data, PET_MANAGEMENT_DATA_KINDS.TRANSFER),
	[PET_MANAGEMENT_REACTION_KINDS.SWITCH]: (_reaction, data) => isDataOfType(data, PET_MANAGEMENT_DATA_KINDS.TRANSFER),
	[PET_MANAGEMENT_REACTION_KINDS.FREE_SELECT]: (_reaction, data) => isDataOfType(data, PET_MANAGEMENT_DATA_KINDS.FREE_SELECT),
	[EXPEDITION_REACTION_KINDS.SELECT]: (_reaction, data) => isDataOfType(data, EXPEDITION_DATA_KINDS.CHOICE),
	[EXPEDITION_REACTION_KINDS.CANCEL]: (_reaction, data) => isDataOfType(data, EXPEDITION_DATA_KINDS.CHOICE),
	[EXPEDITION_REACTION_KINDS.RECALL]: (_reaction, data) => isDataOfType(data, EXPEDITION_DATA_KINDS.PROGRESS),
	[EXPEDITION_REACTION_KINDS.CLOSE]: (_reaction, data) => isDataOfType(data, EXPEDITION_DATA_KINDS.PROGRESS),
	[EXPEDITION_REACTION_KINDS.CLAIM]: (_reaction, data) => isDataOfType(data, EXPEDITION_DATA_KINDS.FINISHED),
	[PET_FEED_REACTION_KINDS.FOOD]: makeChoosableHandler(PET_FEED_REACTION_KINDS.FOOD, (reaction, data) => isDataOfType(data, PET_FEED_DATA_KINDS.GUILD) && reaction.data.amount > 0),
	[CLASSES_REACTION_KINDS.CHOOSE]: (_reaction, data) => isDataOfType(data, CLASSES_DATA_KINDS.COLLECTOR),
	[DEFENSE_REACTION_KINDS.STYLE]: (_reaction, data) => isDataOfType(data, DEFENSE_DATA_KINDS.COLLECTOR),
	[DAILY_BONUS_REACTION_KINDS.OBJECT]: (_reaction, data) => isDataOfType(data, DAILY_BONUS_DATA_KINDS.COLLECTOR),
	[SELL_REACTION_KINDS.ITEM]: (_reaction, data) => isDataOfType(data, SELL_DATA_KINDS.COLLECTOR),
	[EQUIP_REACTION_KINDS.CLOSE]: (_reaction, data) => isDataOfType(data, EQUIP_DATA_KINDS.COLLECTOR),

	// A frightened player does not dare to board: the invitation says so, and only leaves them the way on
	[GENERIC_REACTION_KINDS.ACCEPT]: (_reaction, data) => !isDataOfType(data, SMALL_EVENT_DATA_KINDS.PVE_ISLAND) || !data.data.fearAffectionId,
	[GENERIC_REACTION_KINDS.REFUSE]: () => true,
	[DRINK_REACTION_KINDS.POTION]: () => true,
	[BIG_EVENT_REACTION_KINDS.POSSIBILITY]: makeChoosableHandler(BIG_EVENT_REACTION_KINDS.POSSIBILITY, (_reaction, data) => isDataOfType(data, BIG_EVENT_DATA_KINDS.COLLECTOR)),
	[SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE]: () => true,
	[SMALL_EVENT_REACTION_KINDS.BAD_PET]: makeChoosableHandler(SMALL_EVENT_REACTION_KINDS.BAD_PET, reaction => BAD_PET_ACTION_IDS.has(reaction.data.id)),
	[SMALL_EVENT_REACTION_KINDS.FIGHT_PET]: makeChoosableHandler(SMALL_EVENT_REACTION_KINDS.FIGHT_PET, (_reaction, data) => isDataOfType(data, SMALL_EVENT_DATA_KINDS.FIGHT_PET)),
	[SMALL_EVENT_REACTION_KINDS.GOBLETS_GAME]: makeChoosableHandler(SMALL_EVENT_REACTION_KINDS.GOBLETS_GAME, (reaction, data) => isDataOfType(data, SMALL_EVENT_DATA_KINDS.GOBLETS_GAME)
		&& isKnownGoblet(reaction.data.id, reaction.data.strategy)),
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_EASY]: () => true,
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_MEDIUM]: () => true,
	[SMALL_EVENT_REACTION_KINDS.LOTTERY_HARD]: () => true,
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_INVESTIGATE]: () => true,
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_SEND_PET]: () => true,
	[SMALL_EVENT_REACTION_KINDS.PET_FOOD_CONTINUE]: () => true,
	[SMALL_EVENT_REACTION_KINDS.WITCH]: makeChoosableHandler(SMALL_EVENT_REACTION_KINDS.WITCH, (reaction, data) => isDataOfType(data, SMALL_EVENT_DATA_KINDS.WITCH)
		&& AppIcons.getIconOrNull(`witchSmallEvent.${reaction.data.id}`) !== null),
	[ITEM_REACTION_KINDS.CHOICE_ITEM]: makeChoosableHandler(ITEM_REACTION_KINDS.CHOICE_ITEM, (reaction, data) => isDataOfType(data, ITEM_DATA_KINDS.CHOICE)
		&& itemTypeFromCategory(reaction.data.itemWithDetails.itemCategory) !== null),
	[ITEM_REACTION_KINDS.CHOICE_DRINK_POTION]: makeChoosableHandler(ITEM_REACTION_KINDS.CHOICE_DRINK_POTION, (_reaction, data) => isDataOfType(data, ITEM_DATA_KINDS.CHOICE)),
	[ITEM_REACTION_KINDS.CHOICE_REFUSE]: makeChoosableHandler(ITEM_REACTION_KINDS.CHOICE_REFUSE, (_reaction, data) => isDataOfType(data, ITEM_DATA_KINDS.CHOICE)),
	[ITEM_REACTION_KINDS.ACCEPT_DRINK_POTION]: makeChoosableHandler(ITEM_REACTION_KINDS.ACCEPT_DRINK_POTION, (_reaction, data) => isDataOfType(data, ITEM_DATA_KINDS.ACCEPT)),
	[REPORT_COLLECTOR_REACTION_KINDS.DESTINATION]: makeChoosableHandler(REPORT_COLLECTOR_REACTION_KINDS.DESTINATION, (_reaction, data) => isDataOfType(data, REPORT_COLLECTOR_DATA_KINDS.DESTINATION)),
	[REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY]: makeChoosableHandler(
		REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY,
		(_reaction, data) => isDataOfType(data, REPORT_COLLECTOR_DATA_KINDS.DESTINATION)
	),
	[REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY]: makeChoosableHandler(
		REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY,
		(_reaction, data) => isDataOfType(data, REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT)
	),
	[SHOP_REACTION_KINDS.ITEM]: makeChoosableHandler(SHOP_REACTION_KINDS.ITEM, (_reaction, data) => isDataOfType(data, SHOP_DATA_KINDS.COLLECTOR)),
	[SHOP_REACTION_KINDS.CLOSE]: () => true,
	[SHOP_REACTION_KINDS.SKIP_MISSION_ENTRY]: makeChoosableHandler(SHOP_REACTION_KINDS.SKIP_MISSION_ENTRY, (_reaction, data) => isDataOfType(data, SHOP_DATA_KINDS.SKIP_MISSION)),
	[SHOP_REACTION_KINDS.BUY_SLOT_CATEGORY]: makeChoosableHandler(SHOP_REACTION_KINDS.BUY_SLOT_CATEGORY, (_reaction, data) => isDataOfType(data, SHOP_DATA_KINDS.BUY_SLOT)),
	[CITY_REACTION_KINDS.EXIT]: makeChoosableHandler(CITY_REACTION_KINDS.EXIT, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.INN_MEAL]: makeChoosableHandler(CITY_REACTION_KINDS.INN_MEAL, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.INN_ROOM]: makeChoosableHandler(CITY_REACTION_KINDS.INN_ROOM, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.ENCHANT]: makeChoosableHandler(CITY_REACTION_KINDS.ENCHANT, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.ENCHANTER_DISENCHANT]: makeChoosableHandler(CITY_REACTION_KINDS.ENCHANTER_DISENCHANT, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.SHOP]: makeChoosableHandler(CITY_REACTION_KINDS.SHOP, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.BUY_HOME]: makeChoosableHandler(CITY_REACTION_KINDS.BUY_HOME, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.UPGRADE_HOME]: makeChoosableHandler(CITY_REACTION_KINDS.UPGRADE_HOME, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.MOVE_HOME]: makeChoosableHandler(CITY_REACTION_KINDS.MOVE_HOME, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.HOME_MENU]: makeChoosableHandler(CITY_REACTION_KINDS.HOME_MENU, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.HOME_BED]: makeChoosableHandler(CITY_REACTION_KINDS.HOME_BED, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.HOME_CHEST_CLOSE]: () => false,
	[CITY_REACTION_KINDS.UPGRADE_ITEM]: makeChoosableHandler(CITY_REACTION_KINDS.UPGRADE_ITEM, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.BLACKSMITH_MENU]: makeChoosableHandler(CITY_REACTION_KINDS.BLACKSMITH_MENU, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.BLACKSMITH_UPGRADE]: makeChoosableHandler(CITY_REACTION_KINDS.BLACKSMITH_UPGRADE, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER]: makeChoosableHandler(CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.SCRAP_DEALER_MENU]: makeChoosableHandler(CITY_REACTION_KINDS.SCRAP_DEALER_MENU, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE]: makeChoosableHandler(CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_MENU]: makeChoosableHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_MENU, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE]: makeChoosableHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING]: makeChoosableHandler(CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.DOCTOR]: makeChoosableHandler(CITY_REACTION_KINDS.DOCTOR, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.NOTARY_REPAY_DEBT]: makeChoosableHandler(CITY_REACTION_KINDS.NOTARY_REPAY_DEBT, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.GARDEN_HARVEST]: makeChoosableHandler(CITY_REACTION_KINDS.GARDEN_HARVEST, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.GARDEN_WATER]: makeChoosableHandler(CITY_REACTION_KINDS.GARDEN_WATER, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.GARDEN_COMPOST]: makeChoosableHandler(CITY_REACTION_KINDS.GARDEN_COMPOST, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.GUILD_DOMAIN_MENU]: makeChoosableHandler(CITY_REACTION_KINDS.GUILD_DOMAIN_MENU, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]: makeChoosableHandler(CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.APARTMENT_BUY]: makeChoosableHandler(CITY_REACTION_KINDS.APARTMENT_BUY, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT]: makeChoosableHandler(CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT, (_reaction, data) => isDataOfType(data, CITY_DATA_KINDS.CITY)),
	[UNKNOWN_COLLECTOR_KIND]: () => false
};

/**
 * Turns the protocol kinds into what the player reads. The records above are exhaustive, so adding
 * a collector family without giving it a wording breaks the build here.
 */
export function collectorTitle(data: ReactionCollectorData): string {
	return COLLECTOR_TITLE_HANDLERS[data.type]();
}

export function collectorDescription(collector: SmallEventPrompt & { data: ReactionCollectorData }): string | undefined {
	return COLLECTOR_DESCRIPTION_HANDLERS[collector.data.type](collector.data, collector);
}

/** The emoji heading each event's journal entry on Discord; the recipe seller lends the one of their own small event. */
const EVENT_ICON_PATHS: Partial<Record<ReactionCollectorData["type"], (data: ReactionCollectorData) => string>> = {
	[BIG_EVENT_DATA_KINDS.COLLECTOR]: () => "commands.report",
	[SMALL_EVENT_DATA_KINDS.ALTAR]: () => "smallEvents.altar",
	[SMALL_EVENT_DATA_KINDS.BAD_PET]: () => "smallEvents.badPet",
	[SMALL_EVENT_DATA_KINDS.CART]: () => "smallEvents.cart",
	[SMALL_EVENT_DATA_KINDS.FIGHT_PET]: () => "smallEvents.fightPet",
	[SMALL_EVENT_DATA_KINDS.GARDENER]: () => "smallEvents.gardener",
	[SMALL_EVENT_DATA_KINDS.GOBLETS_GAME]: () => "smallEvents.gobletsGame",
	[SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS]: () => "smallEvents.interactOtherPlayers",
	[SMALL_EVENT_DATA_KINDS.LIMOGES]: () => "smallEvents.limoges",
	[SMALL_EVENT_DATA_KINDS.LOTTERY]: () => "smallEvents.lottery",
	[SMALL_EVENT_DATA_KINDS.PET_FOOD]: () => "smallEvents.petFood",
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: () => "smallEvents.goToPVEIsland",
	[SMALL_EVENT_DATA_KINDS.ARENA_VETERAN_DUEL]: () => "smallEvents.arenaVeteran",
	[SMALL_EVENT_DATA_KINDS.SHOP]: () => "smallEvents.shop",
	[SMALL_EVENT_DATA_KINDS.EPIC_SHOP]: () => "smallEvents.epicItemShop",
	[SMALL_EVENT_DATA_KINDS.RECIPE_SHOP]: data => data.type === SMALL_EVENT_DATA_KINDS.RECIPE_SHOP && data.data.source === "gaspardJo"
		? "smallEvents.ultimateFoodMerchant"
		: "smallEvents.farmer",
	[SMALL_EVENT_DATA_KINDS.WITCH]: () => "smallEvents.witch",
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: data => data.type === REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT ? `monsters.${data.data.monster.id}` : "pveFights.startFight"
};

/** Whether the collector is an event of the journey, told as a journal entry rather than a menu. */
export function isEventPrompt(data: ReactionCollectorData): boolean {
	return EVENT_ICON_PATHS[data.type] !== undefined;
}

export function eventPromptIcon(data: ReactionCollectorData): string | undefined {
	const path = EVENT_ICON_PATHS[data.type]?.(data);
	return path ? AppIcons.getIconOrNull(path) ?? undefined : undefined;
}

/** A yes or a no hides nothing: only the choices an event words are blurred, and the emoji of each stays. */
const NEVER_MASKED_REACTIONS: ReadonlySet<ReactionCollectorReaction["type"]> = new Set([GENERIC_REACTION_KINDS.ACCEPT, GENERIC_REACTION_KINDS.REFUSE]);

function maskedLabel(label: string): string {
	const { emoji } = splitLeadingEmoji(label);
	const confusion = randomTranslation("models:alterations.maskedChoices", { label });
	return emoji ? `${emoji} ${confusion}` : confusion;
}

export function reactionLabel(reaction: ReactionCollectorReaction, data: ReactionCollectorData): string {
	const label = REACTION_LABEL_HANDLERS[reaction.type](reaction, data);
	return choicesMasked(data) && !NEVER_MASKED_REACTIONS.has(reaction.type) ? maskedLabel(label) : label;
}

/**
 * A choice the app does not know how to render yet must not be offered: the player would press a
 * button whose effect is unknown to them.
 */
export function isChoosable(reaction: ReactionCollectorReaction, data?: ReactionCollectorData): boolean {
	return CHOOSABLE_HANDLERS[reaction.type](reaction, data);
}
