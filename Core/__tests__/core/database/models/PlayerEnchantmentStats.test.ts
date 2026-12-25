import {
	describe, expect, it
} from 'vitest';
import Player from '../../../../src/core/database/game/models/Player';
import { ClassDataController } from '../../../../src/data/Class';
import { PlayerActiveObjects } from '../../../../src/core/database/game/models/PlayerActiveObjects';
import { ObjectItem } from '../../../../src/data/ObjectItem';
import { ItemNature } from '../../../../../Lib/src/constants/ItemConstants';
import { Effect } from '../../../../../Lib/src/types/Effect';

/**
 * Build a bare Player instance without going through Sequelize's constructor/DB,
 * only setting the fields read by the stat calculation methods under test.
 */
function buildPlayer(level: number, classId: number): Player {
	const player = Object.create(Player.prototype) as Player;
	player.level = level;
	player.class = classId;
	return player;
}

function buildObjectItem(nature: ItemNature, power: number): ObjectItem {
	return Object.assign(new ObjectItem(), {
		nature,
		power
	});
}

function buildActiveObjects(params: {
	weaponEnchantmentId?: string | null;
	armorEnchantmentId?: string | null;
	potionStat?: number;
}): PlayerActiveObjects {
	const zeroStatsItem = {
		getAttack: () => 0,
		getDefense: () => 0,
		getSpeed: () => 0
	};

	return {
		weapon: {
			item: zeroStatsItem as PlayerActiveObjects['weapon']['item'],
			itemLevel: 0,
			itemEnchantmentId: params.weaponEnchantmentId ?? null
		},
		armor: {
			item: zeroStatsItem as PlayerActiveObjects['armor']['item'],
			itemLevel: 0,
			itemEnchantmentId: params.armorEnchantmentId ?? null
		},
		potion: {
			item: {
				getAttack: () => params.potionStat ?? 0,
				getDefense: () => params.potionStat ?? 0,
				getSpeed: () => params.potionStat ?? 0
			} as PlayerActiveObjects['potion']['item']
		},
		object: { item: buildObjectItem(ItemNature.NONE, 0) }
	};
}

const CLASS_ID = 0;
const LEVEL = 10;

describe('Player enchantment stat calculations', () => {
	describe('getCumulativeAttack', () => {
		it('returns the base attack when no enchantment is equipped', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseAttack = player.getMaxStatsValue().attack;

			expect(player.getCumulativeAttack(buildActiveObjects({}))).toBe(baseAttack);
		});

		it('ignores attack enchantments: they act as an effective-damage multiplier, not a stat bonus', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseAttack = player.getMaxStatsValue().attack;

			expect(player.getCumulativeAttack(buildActiveObjects({ weaponEnchantmentId: 'pvpAttack2' }))).toBe(baseAttack);
			expect(player.getCumulativeAttack(buildActiveObjects({ weaponEnchantmentId: 'pveAttack2' }))).toBe(baseAttack);
			expect(player.getCumulativeAttack(buildActiveObjects({ weaponEnchantmentId: 'allAttack2' }))).toBe(baseAttack);
		});
	});

	describe('getCumulativeDefense', () => {
		it('returns the base defense when no enchantment is equipped', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseDefense = player.getMaxStatsValue().defense;

			expect(player.getCumulativeDefense(buildActiveObjects({}))).toBe(baseDefense);
		});

		it('ignores the defense enchantment: it acts as an incoming-damage multiplier, not a stat bonus', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseDefense = player.getMaxStatsValue().defense;

			expect(player.getCumulativeDefense(buildActiveObjects({ armorEnchantmentId: 'defense3' }))).toBe(baseDefense);
		});
	});

	describe('getCumulativeSpeed', () => {
		it('returns the base speed when no enchantment is equipped', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseSpeed = player.getMaxStatsValue().speed;

			expect(player.getCumulativeSpeed(buildActiveObjects({}))).toBe(baseSpeed);
		});

		it.each([
			['speed1', 1.06],
			['speed2', 1.12],
			['speed3', 1.20]
		])('applies the %s armor enchantment multiplier', (enchantmentId, multiplier) => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseSpeed = player.getMaxStatsValue().speed;
			const activeObjects = buildActiveObjects({ armorEnchantmentId: enchantmentId });

			expect(player.getCumulativeSpeed(activeObjects)).toBe(Math.round(baseSpeed * multiplier));
		});
	});

	describe('getEventSpeed', () => {
		const withAffection = (affectionId: string, endsInMs: number): Player => Object.assign(buildPlayer(LEVEL, CLASS_ID), {
			affectionId,
			affectionEndDate: new Date(Date.now() + endsInMs),
			affectionLastsUntilTrigger: false,
			affectionInheritedFrom: null
		});

		it('reads no speed at all while the player is slow, whatever the equipment', () => {
			const activeObjects = buildActiveObjects({ armorEnchantmentId: 'speed3' });

			expect(withAffection(Effect.SLOW.id, 60_000).getEventSpeed(activeObjects)).toBe(0);
		});

		it('slows a soaked player down to a whole number, as much as in the fights', () => {
			const activeObjects = buildActiveObjects({ armorEnchantmentId: 'speed3' });
			const fullSpeed = buildPlayer(LEVEL, CLASS_ID).getCumulativeSpeed(activeObjects);
			const soakedSpeed = withAffection(Effect.SOAKED.id, 60_000).getEventSpeed(activeObjects);

			expect(soakedSpeed).toBe(Math.round(fullSpeed * 0.6));
			expect(soakedSpeed).toBeLessThan(fullSpeed);
		});

		it('reads the whole speed once the slowness is over, or under another affection', () => {
			const activeObjects = buildActiveObjects({ armorEnchantmentId: 'speed3' });
			const fullSpeed = buildPlayer(LEVEL, CLASS_ID).getCumulativeSpeed(activeObjects);
			expect(fullSpeed).toBeGreaterThan(0);

			expect(withAffection(Effect.SLOW.id, -60_000).getEventSpeed(activeObjects)).toBe(fullSpeed);
			expect(withAffection(Effect.SOAKED.id, -60_000).getEventSpeed(activeObjects)).toBe(fullSpeed);
			expect(withAffection(Effect.TIRED.id, 60_000).getEventSpeed(activeObjects)).toBe(fullSpeed);
		});
	});

	describe('getMaxCumulativeEnergy', () => {
		it('applies the balanced maxEnergy3 armor enchantment multiplier', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const baseEnergy = player.getMaxCumulativeEnergy(buildActiveObjects({}));
			const activeObjects = buildActiveObjects({ armorEnchantmentId: 'maxEnergy3' });

			expect(player.getMaxCumulativeEnergy(activeObjects)).toBe(Math.round(baseEnergy * 1.09));
		});
	});

	describe('getBaseBreath / getMaxBreath', () => {
		it('returns the class base values without an active objects argument', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const playerClass = ClassDataController.instance.getById(CLASS_ID)!;

			expect(player.getBaseBreath()).toBe(playerClass.baseBreath);
			expect(player.getMaxBreath()).toBe(playerClass.maxBreath);
		});

		it.each([
			['baseBreath1', 1],
			['baseBreath2', 2]
		])('adds the level bonus when %s is equipped', (enchantmentId, bonus) => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const playerClass = ClassDataController.instance.getById(CLASS_ID)!;
			const activeObjects = buildActiveObjects({ weaponEnchantmentId: enchantmentId });

			expect(player.getBaseBreath(activeObjects)).toBe(playerClass.baseBreath + bonus);
			expect(player.getBaseBreath(buildActiveObjects({}))).toBe(playerClass.baseBreath);
		});

		it('adds the flat bonus when the maxBreath armor enchantment is equipped', () => {
			const player = buildPlayer(LEVEL, CLASS_ID);
			const playerClass = ClassDataController.instance.getById(CLASS_ID)!;
			const activeObjects = buildActiveObjects({ armorEnchantmentId: 'maxBreath1' });

			expect(player.getMaxBreath(activeObjects)).toBe(playerClass.maxBreath + 3);
			expect(player.getMaxBreath(buildActiveObjects({}))).toBe(playerClass.maxBreath);
		});
	});
});

describe('Player stat calculations with the active potion', () => {
	it('counts the stats of the active potion unless it is left out', () => {
		const player = buildPlayer(LEVEL, CLASS_ID);
		const baseStats = player.getMaxStatsValue();
		const activeObjects = buildActiveObjects({ potionStat: 7 });

		expect(player.getCumulativeAttack(activeObjects)).toBe(baseStats.attack + 7);
		expect(player.getCumulativeDefense(activeObjects)).toBe(baseStats.defense + 7);
		expect(player.getCumulativeSpeed(activeObjects)).toBe(baseStats.speed + 7);
		expect(player.getCumulativeAttack(activeObjects, false)).toBe(baseStats.attack);
		expect(player.getCumulativeDefense(activeObjects, false)).toBe(baseStats.defense);
		expect(player.getCumulativeSpeed(activeObjects, false)).toBe(baseStats.speed);
	});
});

describe('Player stat calculations at an explicit level (tournament level cap)', () => {
	const HIGH_LEVEL = 150;
	const CAPPED_LEVEL = 100;

	it('computes the stats of a high level player as if it were at the given level', () => {
		const highLevelPlayer = buildPlayer(HIGH_LEVEL, CLASS_ID);
		const cappedLevelPlayer = buildPlayer(CAPPED_LEVEL, CLASS_ID);
		const activeObjects = buildActiveObjects({});

		expect(highLevelPlayer.getCumulativeAttack(activeObjects, true, CAPPED_LEVEL)).toBe(cappedLevelPlayer.getCumulativeAttack(activeObjects));
		expect(highLevelPlayer.getCumulativeDefense(activeObjects, true, CAPPED_LEVEL)).toBe(cappedLevelPlayer.getCumulativeDefense(activeObjects));
		expect(highLevelPlayer.getCumulativeSpeed(activeObjects, true, CAPPED_LEVEL)).toBe(cappedLevelPlayer.getCumulativeSpeed(activeObjects));
		expect(highLevelPlayer.getMaxCumulativeEnergy(activeObjects, CAPPED_LEVEL)).toBe(cappedLevelPlayer.getMaxCumulativeEnergy(activeObjects));
		expect(highLevelPlayer.getCumulativeAttack(activeObjects, true, CAPPED_LEVEL)).toBeLessThan(highLevelPlayer.getCumulativeAttack(activeObjects));
	});
});
