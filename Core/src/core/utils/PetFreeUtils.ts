import Player from "../database/game/models/Player";
import { PetEntity } from "../database/game/models/PetEntity";
import Guild from "../database/game/models/Guild";
import { PetFreeConstants } from "../../../../Lib/src/constants/PetFreeConstants";
import { ShelterReleaseTerms } from "../../../../Lib/src/types/ShelterReleaseTerms";
import { guildProbationEnd } from "./GuildJoinUtils";

/**
 * Send the number of milliseconds that remain before the player is allowed to free his pet
 * (a player cannot free pets too often)
 * @param player
 */
function getCooldownRemainingTimeMs(player: Player): number {
	return PetFreeConstants.FREE_COOLDOWN - (new Date().valueOf() - player.lastPetFree.valueOf());
}

/**
 * Whether the player is exempt from the pet free cooldown.
 * Guild chiefs and elders can free pets without waiting; base members keep the cooldown.
 * @param player
 * @param guild the player's guild (null if the player has no guild)
 */
function isExemptFromPetFreeCooldown(player: Player, guild: Guild | null): boolean {
	return guild !== null && guild.isChiefOrElder(player);
}

/**
 * Remaining pet free cooldown for the player, accounting for the chief/elder exemption.
 * @param player
 * @param guild the player's guild (null if the player has no guild)
 */
export function getEffectiveCooldownRemainingTimeMs(player: Player, guild: Guild | null): number {
	return isExemptFromPetFreeCooldown(player, guild) ? 0 : getCooldownRemainingTimeMs(player);
}

/**
 * What a pet costs to free: only a feisty one has to be paid for
 * @param pet
 */
export function getFreeCost(pet: PetEntity): number {
	return pet.isFeisty() ? PetFreeConstants.FREE_FEISTY_COST : 0;
}

/**
 * Returns the amount of money the player is missing to free his pet (0 if the player has enough money)
 * @param player
 * @param playerPet
 */
export function getMissingMoneyToFreePet(player: Player, playerPet: PetEntity): number {
	const cost = getFreeCost(playerPet);
	if (cost === 0) {
		return 0;
	}

	// Money frozen by a debt at the notary cannot pay
	return cost - (player.isMoneyFrozen() ? 0 : player.money);
}

/** A member acts on the shelter of their guild once their probation is over */
export function hasShelterAccess(player: Player, guild: Guild): boolean {
	return player.guildId === guild.id && guildProbationEnd(player, guild) === null;
}

/**
 * What stands between a member and the release of each pet of their shelter, so that a front end can tell it beforehand
 * @param player
 * @param guild
 * @param pets The pets of the shelter, whose order is kept
 */
export function getShelterReleaseTerms(player: Player, guild: Guild, pets: PetEntity[]): ShelterReleaseTerms {
	const probationEndsAt = guildProbationEnd(player, guild);
	const cooldown = getEffectiveCooldownRemainingTimeMs(player, guild);
	return {
		...probationEndsAt === null ? {} : { probationEndsAt },
		...cooldown > 0 ? { cooldownEndsAt: Date.now() + cooldown } : {},
		pets: pets.map(pet => {
			const missingMoney = getMissingMoneyToFreePet(player, pet);
			return {
				cost: getFreeCost(pet), ...missingMoney > 0 ? { missingMoney } : {}
			};
		})
	};
}
