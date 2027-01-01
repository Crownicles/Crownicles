import {
	useCallback, useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GuildCommandRes } from "ws-packets/src/fromServer/guild/GuildRes";
import { GuildCommandOutcome } from "ws-packets/src/objects/Guild";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { guildRefusal } from "@/src/collectors/GuildOutcome";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

/** What the player just did themself is not news: they backed out of a menu, or turned an invitation down. */
function isOwnRefusal(outcome: GuildCommandOutcome): boolean {
	return outcome.type === "cancelled" || outcome.type === "memberAction" && outcome.action === "refused" && outcome.isSelf === true;
}

type GuildOutcomeState = {
	outcome: GuildCommandOutcome | null; clear: () => void;
};
export function useGuildOutcome(): GuildOutcomeState {
	const [outcome, setOutcome] = useState<GuildCommandOutcome | null>(null);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<GuildCommandRes>(GuildCommandRes.wireName, (packet, { answersRequest }) => {
		// The screen that asked shows the refusal where the player made the request.
		if (answersRequest && guildRefusal(packet.outcome) !== null) {
			return;
		}

		setOutcome(isOwnRefusal(packet.outcome) ? null : packet.outcome);
		for (const entity of [
			GAME_ENTITIES.GUILD,
			GAME_ENTITIES.GUILD_STORAGE,
			GAME_ENTITIES.SHELTER,
			GAME_ENTITIES.PROFILE,
			GAME_ENTITIES.MISSIONS,
			GAME_ENTITIES.PET,
			GAME_ENTITIES.REPORT
		]) { queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error); }
	}), [queryClient]);

	// The toast restarts its countdown whenever its dismiss callback changes.
	const clear = useCallback((): void => setOutcome(null), []);
	return {
		outcome, clear
	};
}
