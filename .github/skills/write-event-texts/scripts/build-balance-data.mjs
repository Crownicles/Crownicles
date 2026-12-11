/**
 * Build the balance data of the events from a dump of the production: the typical player profiles,
 * the share of each choice and the visits of each map. Run from the root of the repository:
 *   node .github/skills/write-event-texts/scripts/build-balance-data.mjs
 * The dump (players.md, choices.md, maps.md in .event-rewrites/balance/: the tables printed by the SQL reader)
 * and the queries that make it are in references/balance.md.
 * Writes references/balance-data.json, read by balance.mjs.
 */
import { createRequire } from "node:module";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
	REPO_ROOT, stringifyJson, writeFile
} from "./common.mjs";

const DUMP = join(REPO_ROOT, ".event-rewrites", "balance");
const OUTPUT = join(REPO_ROOT, ".github", "skills", "write-event-texts", "references", "balance-data.json");

// The data classes of the game read resources/ from the current directory
process.chdir(join(REPO_ROOT, "Core"));
const require = createRequire(join(REPO_ROOT, "Core", "dist", "index.js"));
const dist = path => require(join(REPO_ROOT, "Core", "dist", path));
const { ClassDataController } = dist("Core/src/data/Class.js");
const { WeaponDataController } = dist("Core/src/data/Weapon.js");
const { ArmorDataController } = dist("Core/src/data/Armor.js");
const { ObjectItemDataController } = dist("Core/src/data/ObjectItem.js");
const { PotionDataController } = dist("Core/src/data/Potion.js");
const { ItemEnchantment } = dist("Lib/src/types/ItemEnchantment.js");
const { EnchantmentConstants } = dist("Lib/src/constants/EnchantmentConstants.js");

const readResource = (folder, id) => JSON.parse(readFileSync(join(REPO_ROOT, "Core", "resources", folder, `${id}.json`), "utf8"));

/**
 * Parse the markdown table printed by the SQL reader
 * @param {string} text
 * @returns {Record<string, string>[]}
 */
function parseTable(text) {
	const lines = text.split("\n").filter(line => line.startsWith("| "));
	const header = lines[0].split("|").slice(1, -1).map(cell => cell.trim());
	return lines.slice(2).map(line => Object.fromEntries(line.split("|").slice(1, -1).map((cell, i) => [header[i], cell.trim()])));
}

const nullable = value => value === "NULL" || value === "" ? null : value;

/**
 * An equipped weapon or armor: "itemId:itemLevel:enchantmentId"
 */
function parseMainItem(cell) {
	const [itemId, itemLevel, enchantmentId] = (nullable(cell) ?? "0:0:").split(":");
	const enchantment = enchantmentId ? ItemEnchantment.getById(enchantmentId) : null;
	return {
		itemId: Number(itemId),
		itemLevel: Number(itemLevel),
		enchantmentId: enchantmentId || null,
		enchantment: enchantment
			? {
				kind: enchantment.kind.id, type: enchantment.kind.type.id, level: enchantment.level
			}
			: null
	};
}

/**
 * The fight stats of a player, as Player.getCumulativeStats computes them
 */
function cumulativeStats(row, weapon, armor) {
	const playerClass = ClassDataController.instance.getById(Number(row.cl));
	const level = Number(row.lv);
	const max = {
		attack: playerClass.getAttackValue(level), defense: playerClass.getDefenseValue(level), speed: playerClass.getSpeedValue(level)
	};
	const weaponItem = WeaponDataController.instance.getById(weapon.itemId);
	const armorItem = ArmorDataController.instance.getById(armor.itemId);
	const object = ObjectItemDataController.instance.getById(Number(nullable(row.ob) ?? 0)).getCappedStats(max);
	const potion = PotionDataController.instance.getById(Number(nullable(row.po) ?? 0));
	const capped = (item, itemLevel, stat) => Math.min(item[`get${stat}`](itemLevel), max[stat.toLowerCase()]);
	const raw = stat => max[stat.toLowerCase()]
		+ capped(weaponItem, weapon.itemLevel, stat)
		+ capped(armorItem, armor.itemLevel, stat)
		+ object[stat.toLowerCase()]
		+ potion[`get${stat}`]();
	const speedMultiplier = armor.enchantment?.kind === "speed" ? EnchantmentConstants.SPEED_MULTIPLIER[armor.enchantment.level - 1] : 1;
	const energyMultiplier = armor.enchantment?.kind === "maxEnergy" ? EnchantmentConstants.MAX_ENERGY_MULTIPLIER[armor.enchantment.level - 1] : 1;
	const maxEnergy = Math.round(playerClass.getMaxCumulativeEnergyValue(level) * energyMultiplier);
	return {
		attack: Math.max(0, Math.round(raw("Attack"))),
		defense: Math.max(0, Math.round(raw("Defense"))),
		speed: Math.max(0, Math.round(raw("Speed") * speedMultiplier)),
		maxHealth: playerClass.getMaxHealthValue(level),
		energyPercent: Math.floor(Math.max(0, Math.min(maxEnergy - Number(row.fpl), maxEnergy)) / maxEnergy * 100),
		weaponTags: weaponItem.tags ?? []
	};
}

/**
 * A regular player of the production, with everything an outcome requirement reads
 */
function toPlayer(row) {
	const weapon = parseMainItem(row.w);
	const armor = parseMainItem(row.a);
	const stats = cumulativeStats(row, weapon, armor);
	const petTypeId = nullable(row.pet) === null ? null : Number(row.pet);
	const petData = petTypeId === null ? null : readResource("pets", petTypeId);
	return {
		level: Number(row.lv),
		class: Number(row.cl),
		money: Number(row.mo),
		cookingLevel: Number(row.ck),
		karma: 0,
		attack: stats.attack,
		defense: stats.defense,
		speed: stats.speed,
		maxHealth: stats.maxHealth,
		energyPercent: stats.energyPercent,
		weapon: {
			level: weapon.itemLevel, tags: stats.weaponTags, enchantment: weapon.enchantment
		},
		armor: {
			level: armor.itemLevel, enchantment: armor.enchantment
		},
		ownsPet: petTypeId !== null,
		pet: petTypeId === null || row.away === "1"
			? null
			: {
				typeId: petTypeId, rarity: petData.rarity, tags: petData.tags ?? []
			},
		materials: Object.fromEntries((nullable(row.mat) ?? "").split(",").filter(Boolean).map(pair => pair.split(":").map(Number))),
		badges: (nullable(row.bd) ?? "").split(",").filter(Boolean),
		bedAvailable: true
	};
}

const players = parseTable(readFileSync(join(DUMP, "players.md"), "utf8")).map(toPlayer);

/**
 * Share of each choice of each event, from the rows "event | choice | n"
 */
function parseChoices(rows) {
	const counts = {};
	for (const row of rows) {
		counts[row.event] ??= {};
		counts[row.event][row.choice] = (counts[row.event][row.choice] ?? 0) + Number(row.n);
	}
	return Object.fromEntries(Object.entries(counts).map(([eventId, choices]) => {
		const total = Object.values(choices).reduce((sum, count) => sum + count, 0);
		return [eventId, Object.fromEntries(Object.entries(choices).map(([name, count]) => [name, Math.round(count / total * 1000) / 1000]))];
	}));
}

// The level bands of the threshold scale, and three tiers of strength in each band
const LEVEL_BANDS = [
	{
		min: 1, max: 40, label: "débutant"
	},
	{
		min: 41, max: 80, label: "intermédiaire"
	},
	{
		min: 81, max: 110, label: "confirmé"
	},
	{
		min: 111, max: Infinity, label: "vétéran"
	}
];
const TIERS = ["faible", "moyen", "fort"];

/**
 * Rank of each player of a band in its stats: the mean of its percentiles in attack, defense and speed
 */
function powerRanks(band) {
	const percentile = (key, player) => band.filter(other => other[key] < player[key]).length / Math.max(1, band.length - 1);
	return band.map(player => ({
		player, power: (percentile("attack", player) + percentile("defense", player) + percentile("speed", player)) / 3
	})).sort((a, b) => a.power - b.power);
}

/**
 * One real player per band and tier: the median of the tier, so that his pet, money, cooking and equipment come together
 */
function medoidProfiles() {
	const profiles = [];
	LEVEL_BANDS.forEach((band, bandIndex) => {
		const ranked = powerRanks(players.filter(player => player.level >= band.min && player.level <= band.max));
		TIERS.forEach((tier, i) => {
			const cell = ranked.slice(Math.round(i * ranked.length / TIERS.length), Math.round((i + 1) * ranked.length / TIERS.length));
			profiles.push({
				id: `${band.label}-${tier}`,
				label: `${band.label} ${tier} (niveau ${band.min}-${band.max === Infinity ? "+" : band.max})`,
				weight: Math.round(cell.length / players.length * 1000) / 1000,
				// A profile is better than another when neither its band nor its tier is lower
				rank: {
					band: bandIndex, tier: i
				},
				...cell[Math.floor((cell.length - 1) / 2)].player
			});
		});
	});
	return profiles;
}

/**
 * What-if variants of the common player: they weigh nothing in the averages but must not be punished either
 */
function variantProfiles(common) {
	const variant = (id, label, changes) => ({
		...structuredClone(common), id, label, weight: 0, base: common.id, ...changes
	});
	return [
		variant("sans-familier", "joueur courant sans familier", { pet: null }),
		variant("fatigue", "joueur courant fatigué (25 % d'énergie)", { energyPercent: 25 }),
		variant("karma-bas", "joueur courant au karma bas (-60)", { karma: -60 }),
		variant("karma-haut", "joueur courant au karma haut (90)", { karma: 90 }),
		variant("fauche", "joueur courant fauché (300 pièces)", { money: 300 }),
		variant("riche", "joueur courant riche (300 000 pièces)", { money: 300000 }),
		variant("chef", "joueur courant chef cuisinier (cuisine 95)", { cookingLevel: 95 }),
		variant("sans-materiaux", "joueur courant sans matériaux", { materials: {} })
	];
}

const medoids = medoidProfiles();
const data = {
	// The day the production was dumped, not the day the profiles were rebuilt
	measuredAt: statSync(join(DUMP, "players.md")).mtime.toISOString().slice(0, 10),
	players: players.length,
	tiredShare: Math.round(players.filter(player => player.energyPercent < 40).length / players.length * 1000) / 1000,
	profiles: [...medoids, ...variantProfiles(medoids.find(profile => profile.id === "confirmé-moyen"))],
	choiceShares: parseChoices(parseTable(readFileSync(join(DUMP, "choices.md"), "utf8"))),
	mapVisits: Object.fromEntries(parseTable(readFileSync(join(DUMP, "maps.md"), "utf8")).map(row => [Number(row.map), Number(row.arrivals)]))
};
writeFile(OUTPUT, `${stringifyJson(data, "\t")}\n`);
console.log(`${data.profiles.length} profiles from ${players.length} players written to ${OUTPUT}`);
for (const profile of data.profiles) {
	console.log(`  ${profile.id.padEnd(22)} poids ${String(profile.weight).padEnd(6)} niv ${profile.level} att ${profile.attack} déf ${profile.defense} vit ${profile.speed} pièces ${profile.money} cuisine ${profile.cookingLevel} familier ${profile.pet?.typeId ?? "-"} badges ${profile.badges.length}`);
}
