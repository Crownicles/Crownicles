import {
	ReactNode, useEffect, useState
} from "react";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { FIGHT_DATA_KINDS } from "ws-packets/src/fromServer/collectors";
import {
	FULL_SCREEN_KINDS, FullScreen
} from "@/src/design/Sections";
import { useCollectors } from "@/src/collectors/CollectorsContext";
import {
	fightStore, useFight, FightSnapshot
} from "@/src/store/FightStore";
import { FIGHT_ERRORS } from "ws-packets/src/objects/Fight";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { useBigEventOutcome } from "@/src/collectors/ReportEventStore";
import { FightLiveView } from "@/src/components/FightBattle";
import { leadsBackToArena } from "@/src/display/FightWayOut";

function useFightCompletion(fight: FightSnapshot): boolean {
	const queryClient = useQueryClient();

	// Neither a monster nor a friendly fight sends a reward: their end is the result itself.
	const endsOnResult = Boolean(fight.introduction?.opponent.monsterId ?? fight.introduction?.friendly);
	const completed = fight.reward ?? (endsOnResult ? fight.result : null) ?? (fight.error === FIGHT_ERRORS.BUGGED ? fight.error : null);
	useEffect(() => {
		if (!completed) {
			return;
		}
		for (const entity of [
			GAME_ENTITIES.PROFILE,
			GAME_ENTITIES.PET,
			GAME_ENTITIES.MISSIONS,
			GAME_ENTITIES.REPORT,
			GAME_ENTITIES.FIGHT_HISTORY,
			GAME_ENTITIES.LEAGUES,
			GAME_ENTITIES.RANKINGS
		]) { queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error); }
	}, [completed, queryClient]);
	return Boolean(completed);
}

/** Long enough to choose a first action without hurry. */
const TIME_TO_PLAY_MS = 60_000;

/** Opens the fight once its story is read, or while there still is time to play: the turn does not wait for the reader. */
function useOpenAfterStory(fight: FightSnapshot, endTime: number | undefined): void {
	const reading = useBigEventOutcome() !== null;
	const { behindStory } = fight;
	useEffect(() => {
		if (!behindStory) {
			return undefined;
		}
		if (!reading) {
			fightStore.show();
			return undefined;
		}
		if (endTime === undefined) {
			return undefined;
		}
		const timer = setTimeout(fightStore.show, Math.max(0, endTime - Date.now() - TIME_TO_PLAY_MS));
		return (): void => clearTimeout(timer);
	}, [
		behindStory,
		endTime,
		reading
	]);
}

/** A fight taken up again after a restart lies over whatever tab the app opened on: leaving it goes where its button says. */
function useLeaveFight({ introduction }: FightSnapshot): () => void {
	const router = useRouter();
	return (): void => {
		if (leadsBackToArena(introduction)) {
			router.navigate("/arena");
		}
		fightStore.reset();
	};
}

export function FightSession(): ReactNode {
	const fight = useFight();
	const {
		open, react, isAnswerPending
	} = useCollectors();
	const completed = useFightCompletion(fight);
	const leave = useLeaveFight(fight);
	const [toldId, setToldId] = useState<string | null>(null);
	const collector = open.find(entry => entry.data.type === FIGHT_DATA_KINDS.ACTION && entry.data.data.fightId === fight.introduction?.fightId);
	useOpenAfterStory(fight, collector?.endTime);
	if (!fight.visible) {
		return null;
	}

	// A fight holds the player until its end has been told, its last blow included: only its result or an error can be closed.
	const over = completed && toldId === fight.introduction?.fightId || fight.error;
	return <FullScreen onClose={leave} kind={over ? FULL_SCREEN_KINDS.STANDARD : FULL_SCREEN_KINDS.BLOCKING}>
		<FightLiveView key={fight.introduction?.fightId} fight={fight} collector={collector} onChoose={(index): void => {
			if (collector) {
				react(collector.id, index);
			}
		}} submitting={collector ? isAnswerPending(collector.id) : false} onClose={leave} onTold={(): void => setToldId(fight.introduction?.fightId ?? null)} />
	</FullScreen>;
}
