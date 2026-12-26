import { SmallEventResultData } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { Mission } from "ws-packets/src/objects/Mission";
import { PetSex } from "ws-packets/src/objects/OwnedPet";
import { MaterialQuantity } from "ws-packets/src/objects/MaterialQuantity";
import { Scenery } from "ws-packets/src/objects/Scenery";
import { ShownGear } from "ws-packets/src/objects/ShownGear";
import {
	SKY_EVENT_TYPES, SkyAsteroid, SkyEventView, SkyReward
} from "ws-packets/src/objects/Sky";
import { AppIcons } from "@/src/AppIcons";
import {
	anySmallEventText, gearParams, Sceneries, smallEventIntro
} from "@/src/display/SmallEventTexts";
import {
	asteroidParams, craterLoot, roadParams, skyAgenda, skyQuestReward
} from "@/src/display/Sky";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import {
	missionDate, missionDescription
} from "@/src/display/Missions";
import {
	petIcon, petName, petShortField
} from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";
import {
	joinLines, joinParagraphs
} from "@/src/display/Paragraphs";
import { questObjectives } from "@/src/display/Quests";
import { extraDamageStory } from "@/src/display/Affections";
import { ExtraDamage } from "ws-packets/src/objects/Affection";
import { QuestStepObjective } from "ws-packets/src/objects/Quest";

/**
 * The stories Discord tells for the small events that ask nothing of the player, rebuilt from the
 * same translations and the same packet fields so both front ends tell the same adventure.
 */

type Data = SmallEventResultData;
type StoryBuilder = (data: Data) => string;
type SkyRoad = Parameters<typeof roadParams>[0];

function num(data: Data, key: string): number | undefined {
	const value = data[key];
	return typeof value === "number" ? value : undefined;
}

function str(data: Data, key: string): string | undefined {
	const value = data[key];
	return typeof value === "string" ? value : undefined;
}

function record(data: Data, key: string): Data | undefined {
	const value = data[key];
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : undefined;
}

function sex(value: unknown): PetSex {
	return value === "f" ? "f" : "m";
}

function sexContext(value: unknown): string {
	return sex(value);
}

function t(key: string, options: Record<string, unknown> = {}): string {
	return i18n.t(`smallEvents:${key}`, options);
}

/** Core tells every small event what surrounds the player. */
function sceneriesOf(data: Data): Sceneries {
	return Array.isArray(data.sceneries) ? data.sceneries as Scenery[] : undefined;
}

/** A text of the small event, which may be one of those written for the place it happens in. */
function any(data: Data, key: string, options: Record<string, unknown> = {}): string {
	return anySmallEventText(key, sceneriesOf(data), options);
}

/** Any of the texts of a story that tells the equipment of the player. */
function anyWithGear(data: Data, key: string, options: Record<string, unknown> = {}): string {
	return any(data, key, {
		...options, ...gearParams(record(data, "gear") as ShownGear | undefined)
	});
}

function intro(data: Data): string {
	return smallEventIntro(sceneriesOf(data));
}

function duration(minutes: number | undefined): string {
	return formatDurationMinutes(minutes ?? 0);
}

function icon(path: string): string {
	return AppIcons.getIconOrNull(path) ?? "";
}

function pet(data: Data, fields: {
	type: string; sex: string; nickname?: string;
}): string {
	const nickname = fields.nickname ? str(data, fields.nickname) : undefined;
	return petShortField({
		typeId: num(data, fields.type) ?? 0, sex: sex(data[fields.sex]), ...nickname ? { nickname } : {}
	});
}

const OWN_PET = {
	type: "petTypeId", sex: "petSex", nickname: "petNickname"
};

/** The other player's class, in the singular and plural forms the interaction texts use. */
function classDisplays(details: Data): {
	class: string; classPlural: string;
} {
	const id = num(details, "classId") ?? 0;
	return {
		class: i18n.t("models:classFormat", { id }), classPlural: i18n.t("models:classPluralFormat", { id })
	};
}

/** Where each piece of the other player's equipment is named, keyed by the text parameter that shows it. */
const EQUIPMENT_FIELDS = {
	weapon: ["weapons", "weaponId"],
	armor: ["armors", "armorId"],
	object: ["objects", "objectId"],
	potion: ["potions", "potionId"]
} as const;

function equipmentDisplays(details: Data): Record<keyof typeof EQUIPMENT_FIELDS, string> {
	const entries = Object.entries(EQUIPMENT_FIELDS).map(([slot, [category, field]]) => {
		const id = num(details, field);
		return [slot, `${icon(`${category}.${id}`)} ${i18n.t(`models:${category}.${id}`)}`];
	});
	return Object.fromEntries(entries) as Record<keyof typeof EQUIPMENT_FIELDS, string>;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** The "in 3 days" Discord renders from a timestamp, or the date itself where the platform cannot phrase it. */
function timeUntil(timestamp: number): string {
	if (typeof Intl.RelativeTimeFormat !== "function") {
		return missionDate(timestamp);
	}
	const left = timestamp - Date.now();
	const format = new Intl.RelativeTimeFormat(i18n.language, { numeric: "auto" });
	if (Math.abs(left) >= DAY_MS) {
		return format.format(Math.round(left / DAY_MS), "day");
	}
	if (Math.abs(left) >= HOUR_MS) {
		return format.format(Math.round(left / HOUR_MS), "hour");
	}
	return format.format(Math.round(left / MINUTE_MS), "minute");
}

const BIG_BAD_STORIES: Record<string, StoryBuilder> = {
	LIFE_LOSS: data => anyWithGear(data, "bigBad.lifeLoss", { lifeLoss: num(data, "lifeLost") }),
	ALTERATION: data => `${anyWithGear(data, `bigBad.alterationStories.${str(data, "receivedStory")}`)} ${icon(`effects.${str(data, "effectId")}`)}`,
	MONEY_LOSS: data => any(data, "bigBad.moneyLoss", { moneyLost: num(data, "moneyLost") })
};

function dwarfPetFanStory(data: Data): string {
	const hasPet = num(data, "petTypeId") !== undefined;
	const amount = num(data, "amount");
	return `${any(data, "dwarfPetFan.intro")} ${any(data, `dwarfPetFan.${str(data, "interactionName")}`, {
		...hasPet ? { context: data.petSex } : {},
		pet: hasPet ? pet(data, OWN_PET) : "",
		reward: amount === undefined ? "" : t(`dwarfPetFan.reward.${data.isGemReward === true ? "gem" : "money"}`, { amount })
	})}`;
}

function expeditionPet(data: Data): string {
	return num(data, "petTypeId") === undefined ? i18n.t("commands:pet.defaultPetName") : pet(data, OWN_PET);
}

function expeditionBonusKey(data: Data): string {
	if (data.bonusCombatPotion) {
		return "expeditionAdvice.expeditionBonus.combatPotion";
	}
	if (data.bonusItem) {
		return "expeditionAdvice.expeditionBonus.pointsAndItem";
	}
	if (data.bonusMoney) {
		return "expeditionAdvice.expeditionBonus.pointsAndMoney";
	}
	return "expeditionAdvice.expeditionBonus.points";
}

const EXPEDITION_STORIES: Record<string, StoryBuilder> = {
	conditionNotMetPetHungry: data => any(data, "expeditionAdvice.conditions.petHungry", { pet: expeditionPet(data) }),
	conditionNotMetPetFeisty: data => any(data, "expeditionAdvice.conditions.petFeisty", { pet: expeditionPet(data) }),
	conditionNotMetPetNotSeenByTalvar: data => any(data, "expeditionAdvice.conditions.petNotSeenByTalvar", { pet: expeditionPet(data) }),
	conditionNotMetNoPet: data => any(data, "expeditionAdvice.conditions.noPet"),
	conditionNotMetNoGuild: data => any(data, "expeditionAdvice.conditions.noGuild"),
	conditionNotMetLevelTooLow: data => any(data, "expeditionAdvice.conditions.levelTooLow", {
		requiredLevel: num(data, "requiredLevel"), playerLevel: num(data, "playerLevel"), count: num(data, "consolationTokensAmount")
	}),
	talismanIntro: data => {
		const intros = i18n.tArray("smallEvents:expeditionAdvice.talismanIntro");
		return intros[(num(data, "encounterCount") ?? 1) - 1] ?? intros[0];
	},
	talismanReceived: data => any(data, "expeditionAdvice.talismanReceived", { pet: expeditionPet(data) }),
	expeditionBonus: data => any(data, expeditionBonusKey(data), {
		pet: expeditionPet(data), bonusPoints: num(data, "bonusPoints"), bonusMoney: num(data, "bonusMoney")
	})
};

/** Materials have three rarities of their own, drawn with the icon of the item rarity of the same name. */
const MATERIAL_RARITY_ICONS: Record<number, number> = {
	1: 1, 2: 2, 3: 4
};

function findMaterialStory(data: Data): string {
	const materialId = str(data, "materialId");
	const rarity = num(data, "materialRarity") ?? 1;
	return joinParagraphs([
		`${intro(data)}${any(data, `findMaterial.typesStories.${str(data, "materialType")}`)}`,
		t(`findMaterial.foundStories.${rarity}`, {
			materialId, materialEmote: icon(`materials.${materialId}`), rarityEmote: icon(`rarity.${MATERIAL_RARITY_ICONS[rarity] ?? rarity}`), quantity: num(data, "quantity")
		})
	]);
}

function findMissionStory(data: Data): string {
	const mission = record(data, "mission") as Mission | undefined;
	const description = mission ? missionDescription(mission, Date.now()) : "";
	return joinParagraphs([`${intro(data)}${any(data, "findMission.intrigue")}`, `**${description}**`]);
}

function findPetKey(data: Data): string {
	if (data.isPetReceived === true) {
		return data.petIsReceivedByGuild === true ? "givePetGuild" : "givePetPlayer";
	}
	return data.isPetFood === true ? "food" : "noFood";
}

function anyAdvice(): string {
	const advices = i18n.tArrayWithoutCommands("advices:advices");
	return advices[Math.floor(Math.random() * advices.length)] ?? "";
}

function petDisplays(details: Data): Record<string, string> {
	const typeId = num(details, "petId");
	if (!typeId || !details.petSex) {
		return {
			petEmote: "", petName: ""
		};
	}
	const nickname = str(details, "petName");
	const pet = {
		typeId, sex: sex(details.petSex), ...nickname ? { nickname } : {}
	};
	return {
		petEmote: petIcon(pet), petName: petName(pet)
	};
}

function otherPlayerDetails(details: Data): Record<string, unknown> {
	const leagueId = num(details, "leagueId");
	const bossId = str(details, "bossId");
	return {
		level: num(details, "level"),
		...classDisplays(details),
		advice: anyAdvice(),
		...petDisplays(details),
		guildName: str(details, "guildName"),
		...equipmentDisplays(details),
		leagueEmoji: leagueId === undefined ? "" : icon(`leagues.${leagueId}`),
		leagueName: leagueId === undefined ? "" : i18n.t(`models:leagues.${leagueId}`),
		gloryRank: num(details, "gloryRank"),
		gems: num(details, "gems"),
		tokens: num(details, "tokens"),
		monsterName: bossId ? i18n.t(`models:monsters.${bossId}.name`) : "",
		bossLevel: num(details, "bossLevel")
	};
}

function interactOtherPlayersStory(data: Data): string {
	const pseudo = str(data, "playerName");
	const details = record(data, "data");
	if (!pseudo || !details) {
		return any(data, "interactOtherPlayers.no_one");
	}
	const rank = num(details, "rank");
	const playerDisplay = t(`interactOtherPlayers.playerDisplay${rank ? "Ranked" : "Unranked"}`, {
		pseudo, rank
	});
	const interaction = str(data, "playerInteraction") ?? "";
	if (interaction === "EFFECT") {
		return any(data, `interactOtherPlayers.effect.${str(details, "effectId")}`, { playerDisplay });
	}
	return any(data, `interactOtherPlayers.${interaction.toLowerCase()}`, {
		playerDisplay, ...otherPlayerDetails(details)
	});
}

function leagueRewardKey(data: Data): string {
	if (data.rewardToday === true) {
		return "rewardToday";
	}
	return data.enoughFights === true ? "endMessage" : "notEnoughFight";
}

function leagueRewardStory(data: Data): string {
	const endMessage = t(`leagueReward.${leagueRewardKey(data)}`, {
		leagueId: num(data, "leagueId"),
		rewards: t("leagueReward.reward", {
			money: num(data, "money"), xp: num(data, "xp")
		}),
		time: timeUntil(num(data, "nextRewardDate") ?? Date.now())
	});
	return intro(data) + any(data, "leagueReward.intrigue") + endMessage;
}

const PET_TIME_INTERACTIONS = new Set(["gainTime", "loseTime"]);

function petStory(data: Data): string {
	const interaction = str(data, "interactionName") ?? "";
	const amount = num(data, "amount");
	const food = str(data, "food");
	return any(data, `pet.stories.${interaction}`, {
		context: sexContext(data.petSex),
		pet: pet(data, OWN_PET),
		amount,
		amountDisplay: amount && PET_TIME_INTERACTIONS.has(interaction) ? duration(amount) : amount,
		food: food ? `${icon(`foods.${food}`)} ${i18n.t(`models:foods.${food}`, { count: 1 })}` : null,
		badge: icon("badges.legendary_pet"),
		randomAnimal: t("pet.randomAnimal", {
			context: data.randomPetSex,
			randomAnimal: pet(data, {
				type: "randomPetTypeId", sex: "randomPetSex"
			})
		})
	});
}

function smallBadStory(data: Data): string {
	const issue = str(data, "issue");
	const effectId = str(data, "effectId");
	const amount = num(data, "amount");
	const key = issue === "timeLost" && effectId ? `smallBad.${issue}.${effectId}.stories` : `smallBad.${issue}.stories`;
	return intro(data) + any(data, key, { amount: issue === "timeLost" ? duration(amount) : amount });
}

/** The player comes across the astronomer, who then takes the time to look at the sky. */
export function astronomerMeeting(data: Data): string {
	return intro(data) + any(data, "space.intro");
}

export function astronomerSearch(data: Data): string {
	return `${icon("other.telescope")} *${any(data, "space.search")}*`;
}

function dayObjectStory(data: Data): string {
	const asteroid = record(data, "dayObject") as SkyAsteroid | undefined;
	return asteroid
		? any(data, "space.dayObject", asteroidParams(asteroid)) + (asteroid.hazardous ? t("space.hazardous") : "")
		: any(data, "space.cloudy");
}

function fireballStory(data: Data): string | false {
	const fireball = record(data, "fireball") as SkyEventView | undefined;
	return fireball?.details.type === SKY_EVENT_TYPES.FIREBALL && t("space.fireball", roadParams(fireball.details));
}

export function skyRewardOf(data: Data): SkyReward | undefined {
	return record(data, "questReward") as SkyReward | undefined;
}

/** What the astronomer tells once they watched the sky, a fallen fireball first. */
export function astronomerFindings(data: Data): string {
	return joinParagraphs([
		data.telescopeGiven === true && t("space.telescopeGift"),
		skyQuestReward(skyRewardOf(data)),
		fireballStory(data),
		dayObjectStory(data),
		skyAgenda(Array.isArray(data.agenda) ? data.agenda as SkyEventView[] : []),
		any(data, "space.outro")
	]);
}

function craterStory(data: Data): string {
	return joinParagraphs([
		intro(data) + any(data, "crater.stories", roadParams(data.road as SkyRoad)),
		craterLoot(data.loot as MaterialQuantity[]),
		skyQuestReward(skyRewardOf(data))
	]);
}

function staffMemberStory(data: Data): string {
	const members = Object.keys(i18n.tRecord("smallEvents:staffMember.members"));
	const member = members[Math.floor(Math.random() * members.length)];
	return any(data, "staffMember.context", {
		pseudo: member, sentence: t(`staffMember.members.${member}`)
	});
}

const VEIL_QUEST_STEPS = "commands:missions.quests.list.veilTalisman.steps";

function veteranObjectives(data: Data): string | null {
	return questObjectives(Array.isArray(data.objectives) ? data.objectives as QuestStepObjective[] : undefined);
}

/** Brann, the former champion of the arena: his story first, then the tasks that lead to the veil talisman. */
const ARENA_VETERAN_STORIES: Record<string, StoryBuilder> = {
	intro: data => i18n.tArray("smallEvents:arenaVeteran.intro")[(num(data, "introNumber") ?? 1) - 1] ?? "",
	levelTooLow: data => {
		const level = record(data, "levelTooLow") ?? {};
		return any(data, "arenaVeteran.levelTooLow", {
			requiredLevel: num(data, "requiredLevel"), playerLevel: num(level, "playerLevel"), count: num(level, "tokens") ?? 0
		});
	},
	stepEntrusted: data => joinParagraphs([t(`arenaVeteran.steps.${str(data, "stepId")}`, { price: num(data, "settingPrice") }), veteranObjectives(data)]),
	reminder: data => joinParagraphs([
		any(data, "arenaVeteran.reminder"),
		joinLines([
			str(data, "stepId") && t("arenaVeteran.reminderTask", { task: i18n.t(`${VEIL_QUEST_STEPS}.${str(data, "stepId")}.label`) }),
			str(data, "stepId") && t(`arenaVeteran.reminderReasons.${str(data, "stepId")}`),
			veteranObjectives(data)
		])
	])
};

function arenaVeteranStory(data: Data): string {
	const interaction = str(data, "interaction") ?? "";
	return ARENA_VETERAN_STORIES[interaction]?.(data) ?? any(data, `arenaVeteran.${interaction}`, { energyPercent: num(data, "duelEnergyPercent") });
}

function outcomeTimeGainStory(data: Data): string {
	return t("outcomeTimeGain.story", {
		story: i18n.t(`events:${num(data, "eventId")}.possibilities.${str(data, "possibilityId")}.timeGains.${str(data, "outcomeId")}`),
		timeDisplay: duration(num(data, "amount"))
	});
}

function withIntro(key: string, options?: (data: Data) => Record<string, unknown>): StoryBuilder {
	return data => intro(data) + any(data, key, options ? options(data) : {});
}

const STORIES: Record<string, StoryBuilder> = {
	advanceTime: withIntro("advanceTime.stories", data => ({
		time: num(data, "amount"), timeDisplay: duration(num(data, "amount"))
	})),
	arenaVeteran: arenaVeteranStory,
	outcomeTimeGain: outcomeTimeGainStory,
	altarFirstEncounter: withIntro("altar.firstEncounter"),
	bigBad: data => intro(data) + (BIG_BAD_STORIES[str(data, "kind") ?? ""]?.(data) ?? ""),
	boatAdvice: data => any(data, "boatAdvice.intro", { advice: any(data, "boatAdvice.advices") }),
	bonusGuildPVEIsland: data => joinParagraphs([
		t(`bonusGuildPVEIsland.events.${num(data, "event")}.intro`),
		t(`bonusGuildPVEIsland.events.${num(data, "event")}.${str(data, "result")}.${str(data, "surrounding")}`, {
			amount: num(data, "amount"), emoteKey: str(data, "emoteKey")
		})
	]),
	botFacts: withIntro("botFacts.stories", data => ({
		botFact: t(`botFacts.possibleInfo.${str(data, "information")}`, {
			count: num(data, "infoNumber"), infoNumber: num(data, "infoNumber"), infoComplement: i18n.t("models:classFormat", { id: num(data, "infoComplement") ?? 0 })
		})
	})),
	class: data => intro(data) + anyWithGear(data, `class.${str(data, "classKind")}.${str(data, "interactionName")}`, { amount: num(data, "amount") }),
	crater: craterStory,
	doNothing: data => any(data, "doNothing.stories"),
	dwarfPetFan: dwarfPetFanStory,
	expeditionAdvice: data => (EXPEDITION_STORIES[str(data, "interactionType") ?? ""] ?? ((): string => any(data, "expeditionAdvice.advice")))(data),
	farmer: data => intro(data) + any(data, "farmer.stories") + any(data, `farmer.rewards.${str(data, "interactionName")}`, { count: num(data, "amount") }),
	findItem: withIntro("findItem.stories"),
	findMaterial: findMaterialStory,
	findMission: findMissionStory,
	findPet: data => intro(data) + any(data, `findPet.${findPetKey(data)}`, {
		context: data.petSex,
		pet: pet(data, {
			type: "petTypeID", sex: "petSex"
		})
	}),
	findPotion: withIntro("findPotion.stories"),
	haunted: data => any(data, "haunted"),
	infoFight: data => any(data, "infoFight.intro") + (data.showHandednessInfo === true
		? t(`infoFight.handednessDescription.${data.isLeftHanded === true ? "leftHanded" : "rightHanded"}`)
		: any(data, "infoFight.fightActions")),
	interactOtherPlayers: interactOtherPlayersStory,
	leagueReward: leagueRewardStory,
	pet: petStory,
	petDropToken: withIntro("petDropToken.stories", data => ({
		pet: pet(data, OWN_PET), owner: str(data, "ownerName")
	})),
	reputation: data => intro(data) + any(data, `reputation.${str(data, "tier")}`),
	smallBad: smallBadStory,
	space: data => joinParagraphs([astronomerMeeting(data), astronomerFindings(data)]),
	staffMember: staffMemberStory,
	ultimateFoodMerchant: data => intro(data) + any(data, "ultimateFoodMerchant.stories")
		+ any(data, `ultimateFoodMerchant.rewards.${str(data, "interactionName")}`, {
			count: num(data, "amount"), moneyEmote: icon("unitValues.money")
		}),
	winEnergy: withIntro("winEnergy.stories"),
	winEnergyOnIsland: withIntro("winEnergyOnIsland.stories", data => ({ energy: num(data, "amount") })),
	winGuildXP: data => anyWithGear(data, "winGuildXP.stories", { guild: str(data, "guildName") }) + t("winGuildXP.end", { xp: num(data, "amount") }),
	winHealth: withIntro("winHealth.stories", data => ({ health: num(data, "amount") })),
	winPersonalXP: data => intro(data) + anyWithGear(data, "winPersonalXP.stories") + t("winPersonalXP.end", { xp: num(data, "amount") })
};

/** Some small events send a packet whose name is not the one their emoji is filed under. */
const ICON_KEYS: Record<string, string> = {
	altarFirstEncounter: "altar"
};

export function smallEventKey(eventName: string): string {
	return eventName
		.replace(/^SmallEvent/, "")
		.replace(/Packet$/, "")
		.replace(/^[A-Z]/, first => first.toLowerCase());
}

export function smallEventIcon(key: string): string | undefined {
	return AppIcons.getIconOrNull(`smallEvents.${ICON_KEYS[key] ?? key}`) ?? undefined;
}

/** The stories tell what the event itself gave: the coins a blessing added have their own line under them. */
function withoutBlessingBonus(data: Data): Data {
	const bonus = num(data, "moneyBlessingBonus");
	if (!bonus) {
		return data;
	}
	const field = num(data, "bonusMoney") === undefined ? "amount" : "bonusMoney";
	return {
		...data, [field]: (num(data, field) ?? 0) - bonus
	};
}

/** The Discord story of an automatic small event, or null for an event Discord does not narrate. */
export function smallEventStory(key: string, data: Data): string | null {
	const story = STORIES[key];
	return story ? joinParagraphs([story(withoutBlessingBonus(data)), extraDamageStory(record(data, "extraDamage") as ExtraDamage | undefined)]) : null;
}
