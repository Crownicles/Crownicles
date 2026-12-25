import { OUTCOME_EQUIPMENT } from "../../../src/data/events/OutcomeEquipment";
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { MaterialType } from "../../../../Lib/src/types/MaterialType";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { EVENT_OUTCOME_BADGES } from "../../../../Lib/src/types/Badge";
import { BigEventConstants } from "../../../../Lib/src/constants/BigEventConstants";
import { PetFood } from "../../../../Lib/src/types/PetFood";

const petFoods: string[] = Object.values(PetFood);
const materialTypes: string[] = Object.values(MaterialType);
const enchantmentKinds = [...new Set(ItemEnchantment.getAllEnchantments().map(e => e.kind.id))];
const enchantmentTypes = [...new Set(ItemEnchantment.getAllEnchantments().map(e => e.kind.type.id))];
const weaponsDir = join(__dirname, "../../../resources/weapons");
const weaponTagsCarried = new Set<string>(
	readdirSync(weaponsDir)
		.filter(file => file.endsWith(".json"))
		.flatMap(file => (JSON.parse(readFileSync(join(weaponsDir, file), "utf8")).tags ?? []) as string[])
);
const monstersDir = join(__dirname, "../../../resources/monsters");
const monsterIds = new Set(readdirSync(monstersDir).map(file => file.replace(/\.json$/u, "")));
const frenchEventTexts = JSON.parse(readFileSync(join(__dirname, "../../../../Lang/fr/events.json"), "utf8"));
const fightConsequenceKeys = ["money", "health", "experience", "effect", "lostTime", "randomItem"];
const petsDir = join(__dirname, "../../../resources/pets");
const petTagsCarried = new Set<string>(
	readdirSync(petsDir)
		.filter(file => file.endsWith(".json"))
		.flatMap(file => (JSON.parse(readFileSync(join(petsDir, file), "utf8")).tags ?? []) as string[])
);

describe("Event JSON Validation", () => {
	const eventsDir = join(__dirname, "../../../resources/events");
	const eventFiles = readdirSync(eventsDir).filter(file => file.endsWith(".json"));

	// The intro variants each event leaves: the traces other events may read
	const leftVariantsByEvent = new Map<number, Set<string>>(eventFiles.map(file => [
		parseInt(file, 10),
		new Set(Object.values(JSON.parse(readFileSync(join(eventsDir, file), "utf8")).possibilities ?? {})
			.flatMap((possibility: any) => Object.values(possibility.outcomes ?? {}).map((outcome: any) => outcome.introVariant))
			.filter((variant: unknown): variant is string => typeof variant === "string"))
	]));

	// Liste des propriétés valides dans requirements
	const validRequirements = [
		"level",
		"karma", 
		"health",
		"defense",
		"attack",
		"speed",
		"energyPercent",
		"money",
		"campaignCurrentMissionId",
		"validPetTypeIds",
		"excludedPetTypeIds",
		"petTags",
		"petRarity",
		"hasPet",
		"validClassIds",
		"cookingLevel",
		"materials",
		"enchantment",
		"weaponLevel",
		"armorLevel",
		"weaponTags",
		"equipment",
		"badges",
		"introVariant",
		"excludedIntroVariants",
		"traces",
		"excludedTraces"
	];

	// These missions only progress through the tags of the events: without any carrier they cannot be completed
	it.each(["meetHermit", "meetGruffo", "bigFeast", "drinkAlcohol"])("should keep the %s mission tag on at least one event", missionTag => {
		const carriers = eventFiles.filter(file => {
			const event = JSON.parse(readFileSync(join(eventsDir, file), "utf8"));
			const possibilities: any[] = Object.values(event.possibilities ?? {});
			const outcomes: any[] = possibilities.flatMap(possibility => Object.values(possibility.outcomes ?? {}));
			return [event, ...possibilities, ...outcomes].some(({ tags }) => tags?.includes(missionTag));
		});
		expect(carriers).not.toEqual([]);
	});

	eventFiles.forEach(filename => {
		describe(`Event file: ${filename}`, () => {
			let eventData: any;

			it("should have valid JSON structure", () => {
				const filePath = join(eventsDir, filename);
				const content = readFileSync(filePath, "utf8");
				
				expect(() => {
					eventData = JSON.parse(content);
				}).not.toThrow();
			});

			it("should end, whatever trace its intro shows, with an outcome any player can get, played when the chosen possibility has none left", () => {
				const conditionKeys = ["condition", "consumeMaterials", "useBed", "avoidPreviousMap"];

				// The trace shown by the intro is the only requirement an outcome for any player may have: every player shows one
				const introTraceKeys = ["introVariant", "excludedIntroVariants"];
				const endOutcomes = Object.values(eventData.possibilities?.end?.outcomes ?? {}) as Record<string, unknown>[];
				const isForAnyPlayerShowing = (outcome: Record<string, unknown>, shownVariant: string | undefined): boolean => {
					const requirements = (outcome.requirements ?? {}) as {
						introVariant?: string; excludedIntroVariants?: string[];
					};
					return conditionKeys.every(key => !outcome[key])
						&& Object.keys(requirements).every(key => introTraceKeys.includes(key))
						&& (requirements.introVariant === undefined || requirements.introVariant === shownVariant)
						&& !(shownVariant !== undefined && requirements.excludedIntroVariants?.includes(shownVariant))
						&& !((outcome.tags ?? []) as string[]).includes(BigEventConstants.MONEY_USAGE_TAG);
				};
				const shownVariants = [undefined, ...leftVariantsByEvent.get(parseInt(filename, 10)) ?? []];

				expect(shownVariants.filter(shownVariant => !endOutcomes.some(outcome => isForAnyPlayerShowing(outcome, shownVariant)))).toEqual([]);
			});

			it("should not contain deprecated petTypeId in requirements", () => {
				if (!eventData?.possibilities) return;

				const deprecatedFields: string[] = [];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements) return;
						
						if (outcome.requirements.petTypeId !== undefined) {
							deprecatedFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.petTypeId`);
						}
					});
				});

				expect(deprecatedFields).toEqual([]);
			});

			it("should have validPetTypeIds as array when present", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements?.validPetTypeIds) return;
						
						if (!Array.isArray(outcome.requirements.validPetTypeIds)) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.validPetTypeIds should be array, got ${typeof outcome.requirements.validPetTypeIds}`);
						} else {
							// Vérifier que tous les éléments sont des nombres
							outcome.requirements.validPetTypeIds.forEach((id: any, index: number) => {
								if (typeof id !== "number") {
									invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.validPetTypeIds[${index}] should be number, got ${typeof id}`);
								}
							});
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only use pet tags that at least one pet carries", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						const petTags = outcome.requirements?.petTags;
						if (petTags === undefined) return;
						if (!Array.isArray(petTags) || petTags.length === 0) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.petTags should be a non-empty array`);
							return;
						}
						petTags.filter((tag: unknown) => !petTagsCarried.has(tag as string))
							.forEach((tag: unknown) => invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.petTags: no pet has the tag ${String(tag)}`));
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should give a pet only to a player who can take it", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						const hasPet = outcome.requirements?.hasPet;
						if (hasPet !== undefined && typeof hasPet !== "boolean") {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.hasPet should be a boolean`);
						}
						if (!outcome.givePet && !outcome.randomPet) return;
						// Without room for it, the pet would be lost: the player owns none, or there is room in the guild shelter
						const canTakePet = hasPet === false || outcome.condition?.canAcceptPet === true || possibility.condition?.canAcceptPet === true;
						if (!canTakePet) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey} gives a pet without "hasPet": false nor the canAcceptPet condition`);
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only use weapon tags that at least one weapon carries", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						const weaponTags = outcome.requirements?.weaponTags;
						if (weaponTags === undefined) return;
						if (!Array.isArray(weaponTags) || weaponTags.length === 0) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.weaponTags should be a non-empty array`);
							return;
						}
						weaponTags.filter((tag: unknown) => !weaponTagsCarried.has(tag as string))
							.forEach((tag: unknown) => invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.weaponTags: no weapon has the tag ${String(tag)}`));
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should require the equipment the French texts tell", () => {
				if (!eventData?.possibilities) return;

				const known = Object.values(OUTCOME_EQUIPMENT) as string[];
				const problems: string[] = [];
				for (const [possibilityKey, possibility] of Object.entries<any>(eventData.possibilities)) {
					for (const [outcomeKey, outcome] of Object.entries<any>(possibility.outcomes ?? {})) {
						const path = `${possibilityKey}.outcomes.${outcomeKey}`;
						const equipment: string[] = outcome.requirements?.equipment ?? [];
						const text: string = frenchEventTexts[filename.replace(/\.json$/u, "")]?.possibilities?.[possibilityKey]?.outcomes?.[outcomeKey] ?? "";
						equipment.filter(asked => !known.includes(asked)).forEach(asked => problems.push(`${path}: unknown equipment ${asked}`));
						if (/votre (?:lourde )?armure/iu.test(text) && !equipment.includes(OUTCOME_EQUIPMENT.HEAVY_ARMOR)) {
							problems.push(`${path}: tells the armor of the player without asking for a heavy armor`);
						}
					}
				}

				expect(problems).toEqual([]);
			});

			it("should only use the badges allowed in event outcomes", () => {
				if (!eventData?.possibilities) return;

				const allowed: readonly string[] = EVENT_OUTCOME_BADGES;
				const invalidFields: string[] = [];
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						const badges = outcome.requirements?.badges;
						if (badges === undefined) return;
						if (!Array.isArray(badges) || badges.length === 0) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.badges should be a non-empty array`);
							return;
						}
						badges.filter((badge: unknown) => !allowed.includes(badge as string))
							.forEach((badge: unknown) => invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.badges: ${String(badge)} is not an event outcome badge`));
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should have validClassIds as array when present", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements?.validClassIds) return;
						
						if (!Array.isArray(outcome.requirements.validClassIds)) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.validClassIds should be array, got ${typeof outcome.requirements.validClassIds}`);
						} else {
							// Vérifier que tous les éléments sont des nombres
							outcome.requirements.validClassIds.forEach((id: any, index: number) => {
								if (typeof id !== "number") {
									invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.validClassIds[${index}] should be number, got ${typeof id}`);
								}
							});
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only contain valid requirement properties", () => {
				if (!eventData?.possibilities) return;

				const invalidProperties: string[] = [];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements) return;
						
						Object.keys(outcome.requirements).forEach(reqKey => {
							if (!validRequirements.includes(reqKey)) {
								invalidProperties.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.${reqKey} is not a valid requirement property`);
							}
						});
					});
				});

				expect(invalidProperties).toEqual([]);
			});

			it("should have correct structure for range-based requirements", () => {
				if (!eventData?.possibilities) return;

				const invalidRanges: string[] = [];
				const rangeBasedRequirements = ["level", "karma", "health", "defense", "attack", "speed", "energyPercent", "money", "petRarity", "cookingLevel", "weaponLevel", "armorLevel"];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements) return;
						
						rangeBasedRequirements.forEach(reqType => {
							const requirement = outcome.requirements[reqType];
							if (!requirement) return;
							
							if (typeof requirement !== "object" || requirement === null) {
								invalidRanges.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.${reqType} should be an object`);
								return;
							}
							
							// Vérifier que min et max sont des nombres si présents
							if (requirement.min !== undefined && typeof requirement.min !== "number") {
								invalidRanges.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.${reqType}.min should be a number`);
							}
							
							if (requirement.max !== undefined && typeof requirement.max !== "number") {
								invalidRanges.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.${reqType}.max should be a number`);
							}
							
							// Vérifier qu'au moins min ou max est défini
							if (requirement.min === undefined && requirement.max === undefined) {
								invalidRanges.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.${reqType} should have at least min or max defined`);
							}
						});
					});
				});

				expect(invalidRanges).toEqual([]);
			});

			it("should have campaignCurrentMissionId as number when present", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];
				
				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					if (!possibility.outcomes) return;
					
					Object.entries(possibility.outcomes).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.requirements?.campaignCurrentMissionId) return;
						
						if (typeof outcome.requirements.campaignCurrentMissionId !== "number") {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.requirements.campaignCurrentMissionId should be number, got ${typeof outcome.requirements.campaignCurrentMissionId}`);
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only trigger fights against a known monster, with energy and both texts", () => {
				if (!eventData?.possibilities) return;

				const eventId = filename.replace(/\.json$/u, "");
				const invalidFields: string[] = [];

				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (!outcome.fight) return;
						const path = `${possibilityKey}.outcomes.${outcomeKey}`;
						const { monster, level, won, lost } = outcome.fight;
						if (!monsterIds.has(monster)) {
							invalidFields.push(`${path}.fight.monster ${monster} is not a monster`);
						}
						if (!Number.isInteger(level) || level < 1) {
							invalidFields.push(`${path}.fight.level should be a positive integer`);
						}
						Object.keys({ ...won, ...lost }).filter(key => !fightConsequenceKeys.includes(key))
							.forEach(key => invalidFields.push(`${path}.fight consequence ${key} is not supported`));
						if (!(outcome.requirements?.energyPercent?.min >= 1)) {
							invalidFields.push(`${path} triggers a fight: it needs requirements.energyPercent.min of at least 1`);
						}
						const texts = frenchEventTexts[eventId]?.possibilities?.[possibilityKey]?.fights?.[outcomeKey];
						if (typeof texts?.won !== "string" || typeof texts?.lost !== "string") {
							invalidFields.push(`${path} triggers a fight: Lang/fr needs possibilities.${possibilityKey}.fights.${outcomeKey}.won and .lost`);
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only give a known pet food, in a positive quantity", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];

				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (outcome.giveFood === undefined) return;
						const { type, quantity } = outcome.giveFood;
						if (!petFoods.includes(type) || !Number.isInteger(quantity) || quantity < 1) {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey}.giveFood is invalid: ${JSON.stringify(outcome.giveFood)}`);
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should have a French intro for every intro variant an outcome leaves", () => {
				if (!eventData?.possibilities) return;

				const eventId = filename.replace(/\.json$/u, "");
				const invalidFields: string[] = [];

				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						if (outcome.introVariant === undefined) return;
						if (typeof frenchEventTexts[eventId]?.introVariants?.[outcome.introVariant] !== "string") {
							invalidFields.push(`${possibilityKey}.outcomes.${outcomeKey} leaves the intro variant ${outcome.introVariant}: Lang/fr needs introVariants.${outcome.introVariant}`);
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			it("should only require or exclude an intro variant that an outcome of the event leaves", () => {
				if (!eventData?.possibilities) return;

				const outcomes = Object.entries(eventData.possibilities).flatMap(([possibilityKey, possibility]: [string, any]) =>
					Object.entries(possibility.outcomes ?? {}).map(([outcomeKey, outcome]) => [`${possibilityKey}.outcomes.${outcomeKey}`, outcome] as [string, any]));
				const leftVariants = new Set(outcomes.map(([, outcome]) => outcome.introVariant).filter(variant => variant !== undefined));

				expect(outcomes.flatMap(([path, outcome]) => [outcome.requirements?.introVariant, ...outcome.requirements?.excludedIntroVariants ?? []]
					.filter(variant => variant !== undefined && !leftVariants.has(variant))
					.map(variant => `${path} names the intro variant ${variant}, which no outcome of the event leaves`))).toEqual([]);
			});

			it("should only read a trace that another event leaves", () => {
				if (!eventData?.possibilities) return;

				const eventId = parseInt(filename, 10);
				const invalidFields: string[] = [];

				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						for (const key of ["traces", "excludedTraces"]) {
							const traces = outcome.requirements?.[key];
							if (traces === undefined) continue;
							const path = `${possibilityKey}.outcomes.${outcomeKey}.requirements.${key}`;
							if (!Array.isArray(traces) || traces.length === 0) {
								invalidFields.push(`${path} should be a non-empty array`);
								continue;
							}
							traces.forEach((trace: any, index: number) => {
								if (!Number.isInteger(trace?.eventId) || typeof trace?.introVariant !== "string" || Object.keys(trace).length !== 2) {
									invalidFields.push(`${path}[${index}] should be { eventId, introVariant }`);
								}
								else if (trace.eventId === eventId) {
									invalidFields.push(`${path}[${index}] reads the trace of its own event: use introVariant or excludedIntroVariants`);
								}
								else if (!leftVariantsByEvent.get(trace.eventId)?.has(trace.introVariant)) {
									invalidFields.push(`${path}[${index}]: no outcome of the event ${trace.eventId} leaves the intro variant ${trace.introVariant}`);
								}
							});
						}
					});
				});

				expect(invalidFields).toEqual([]);
			});

			// That every trace can always be removed is checked with the player profiles, in eventsRequirements.test.ts
			it("should only remove an intro variant on an outcome that requires it", () => {
				if (!eventData?.possibilities) return;

				expect(Object.entries(eventData.possibilities).flatMap(([possibilityKey, possibility]: [string, any]) =>
					Object.entries(possibility.outcomes ?? {})
						.filter(([, outcome]: [string, any]) => outcome.removeIntroVariant !== undefined
							&& (outcome.removeIntroVariant !== true || outcome.requirements?.introVariant === undefined))
						.map(([outcomeKey]) => `${possibilityKey}.outcomes.${outcomeKey} removes a trace: removeIntroVariant must be true, with requirements.introVariant`)))
					.toEqual([]);
			});

			it("should only use known material types and enchantments", () => {
				if (!eventData?.possibilities) return;

				const invalidFields: string[] = [];

				Object.entries(eventData.possibilities).forEach(([possibilityKey, possibility]: [string, any]) => {
					Object.entries(possibility.outcomes ?? {}).forEach(([outcomeKey, outcome]: [string, any]) => {
						const path = `${possibilityKey}.outcomes.${outcomeKey}.requirements`;
						const { materials, enchantment } = outcome.requirements ?? {};
						if (materials?.type !== undefined && !materialTypes.includes(materials.type)) {
							invalidFields.push(`${path}.materials.type ${materials.type} is not a material type`);
						}
						if (enchantment?.slot !== undefined && !["weapon", "armor"].includes(enchantment.slot)) {
							invalidFields.push(`${path}.enchantment.slot ${enchantment.slot} should be weapon or armor`);
						}
						(enchantment?.types ?? []).filter((type: string) => !enchantmentTypes.includes(type))
							.forEach((type: string) => invalidFields.push(`${path}.enchantment.types ${type} is not an enchantment type`));
						(enchantment?.kinds ?? []).filter((kind: string) => !enchantmentKinds.includes(kind))
							.forEach((kind: string) => invalidFields.push(`${path}.enchantment.kinds ${kind} is not an enchantment kind`));
					});
				});

				expect(invalidFields).toEqual([]);
			});
		});
	});
});
