import { Player } from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import { GuildConstants } from "../../../../Lib/src/constants/GuildConstants";
import {
	PLAYER_SEARCH_OBSTACLES, PLAYER_SEARCH_PURPOSES, PlayerSearchObstacle, PlayerSearchPurpose
} from "../../../../Lib/src/constants/PlayerSearchConstants";
import { Effect } from "../../../../Lib/src/types/Effect";

/**
 * Why a player can't become a member of any guild now, whatever they are doing
 */
export function getMembershipObstacle(player: Player): PlayerSearchObstacle | null {
	if (player.level < GuildConstants.REQUIRED_LEVEL) {
		return PLAYER_SEARCH_OBSTACLES.LEVEL_TOO_LOW;
	}
	return player.hasAGuild() ? PLAYER_SEARCH_OBSTACLES.ALREADY_IN_GUILD : null;
}

/**
 * Why a player can't answer an offer now
 */
export function getAvailabilityObstacle(player: Player): PlayerSearchObstacle | null {
	if (player.isDead()) {
		return PLAYER_SEARCH_OBSTACLES.DEAD;
	}
	return Maps.isOnPveIsland(player) || Maps.isOnBoat(player) ? PLAYER_SEARCH_OBSTACLES.ON_ISLAND : null;
}

function getPetSaleObstacle(buyer: Player, seller: Player): PlayerSearchObstacle | null {
	if (seller.guildId !== null && buyer.guildId === seller.guildId) {
		return PLAYER_SEARCH_OBSTACLES.SAME_GUILD;
	}
	return buyer.petId === null ? getAvailabilityObstacle(buyer) : PLAYER_SEARCH_OBSTACLES.HAS_PET;
}

const OBSTACLES_BY_PURPOSE: Record<PlayerSearchPurpose, (target: Player, seeker: Player) => PlayerSearchObstacle | null> = {
	[PLAYER_SEARCH_PURPOSES.GUILD_INVITE]: target => getMembershipObstacle(target) ?? getAvailabilityObstacle(target),
	[PLAYER_SEARCH_PURPOSES.UNLOCK]: target => target.effectId === Effect.JAILED.id ? null : PLAYER_SEARCH_OBSTACLES.NOT_JAILED,
	[PLAYER_SEARCH_PURPOSES.PET_SALE]: getPetSaleObstacle,
	[PLAYER_SEARCH_PURPOSES.PROFILE]: () => null
};

/**
 * Why the seeker can't do what they want with a player, as far as anyone could tell from that player's profile.
 * The command itself checks again, and more: a buyer without enough money is only refused there, their purse being their own business.
 */
export function getObstacle(purpose: PlayerSearchPurpose, target: Player, seeker: Player): PlayerSearchObstacle | null {
	return OBSTACLES_BY_PURPOSE[purpose](target, seeker);
}
