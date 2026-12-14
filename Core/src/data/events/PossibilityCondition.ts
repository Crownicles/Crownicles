import Player from "../../core/database/game/models/Player";
import Guild, { Guilds } from "../../core/database/game/models/Guild";
import { GuildPets } from "../../core/database/game/models/GuildPet";

async function verifyConditionCanAcceptPet(condition: PossibilityCondition, player: Player): Promise<boolean> {
	if (!condition.canAcceptPet) {
		return true;
	}

	let guild: Guild | null;

	// Search for a user's guild
	try {
		guild = await Guilds.getById(player.guildId) ?? null;
	}
	catch {
		guild = null;
	}

	const noRoomInGuild = !guild ? true : guild.isPetShelterFull(await GuildPets.getOfGuild(guild.id));

	return !(noRoomInGuild && player.petId !== null);
}

/**
 * Whether the player may pick the possibility: a minimum level, the trace of the event the intro shows, and room for a new pet
 * @param condition - The condition of the possibility
 * @param player - The player
 * @param shownIntroVariant - The trace of the event the intro of this occurrence shows, if any
 */
export async function verifyPossibilityCondition(condition: PossibilityCondition, player: Player, shownIntroVariant?: string): Promise<boolean> {
	return player.level >= (condition.level ?? 0)
		&& (!condition.introVariants || (shownIntroVariant !== undefined && condition.introVariants.includes(shownIntroVariant)))
		&& await verifyConditionCanAcceptPet(condition, player);
}

export interface PossibilityCondition {
	level?: number;
	canAcceptPet?: boolean;

	/**
	 * The possibility only shows while the intro shows one of these traces of the event (a friendship built over the visits, for instance)
	 */
	introVariants?: string[];
}
