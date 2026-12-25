import { PlayerSearchObstacle } from "../constants/PlayerSearchConstants";

/** What is told of a player found by their name: nothing their public profile does not already show */
export type FoundPlayer = {
	keycloakId: string;
	level: number;
	classId: number;
	obstacle?: PlayerSearchObstacle;
};
