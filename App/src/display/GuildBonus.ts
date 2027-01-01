import { GuildMembership } from "ws-packets/src/objects/Guild";

/** Whether the shared bonus waits to be claimed, by the clock of the device; 0 stands for a clock not read yet. */
export function isGuildBonusReady({ daily }: GuildMembership, now: number): boolean {
	return now > 0 && !daily.blockedByIsland && daily.availableAt <= now;
}
