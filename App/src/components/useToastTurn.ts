import { useAdventureBusy } from "@/src/components/UnlockCelebration";
import { useJourney } from "@/src/journey/useJourney";
import { useCelebrationShown } from "@/src/store/OutcomeShownStore";
import { useMissionRewards } from "@/src/store/MissionRewardsStore";

/** A toast waits for the adventure to finish its story, for any unlock to be announced, and for the window over the app to close. */
export function useToastTurn(): boolean {
	const busy = useAdventureBusy();
	const { unannounced } = useJourney();
	const covered = useCelebrationShown();
	return !busy && !covered && unannounced === null;
}

/** An announcement of lesser weight also lets the mission toast go first. */
export function useAnnouncementTurn(): boolean {
	const myTurn = useToastTurn();
	const { unannounced: missionsToAnnounce } = useMissionRewards();
	return myTurn && missionsToAnnounce === 0;
}
