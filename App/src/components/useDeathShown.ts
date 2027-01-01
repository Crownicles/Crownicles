import { useAdventureTelling } from "@/src/components/UnlockCelebration";
import { usePlayerIsDead } from "@/src/store/usePlayerIsDead";

/** Whether the character is dead and the player knows it: the event that killed them is told first, as on Discord. */
export function useDeathShown(): boolean {
	const dead = usePlayerIsDead();
	const telling = useAdventureTelling();
	return dead && !telling;
}
