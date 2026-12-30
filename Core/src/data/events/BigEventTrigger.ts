import Player from "../../core/database/game/models/Player";
import { LogsReadRequests } from "../../core/database/logs/LogsReadRequests";
import { BigEvent } from "../BigEvent";
import { DAYS } from "../../../../Lib/src/constants/TimeConstants";
import { StepQuestId } from "../../../../Lib/src/constants/QuestConstants";
import { getQuestProgress } from "../../core/quests/Quests";

const dateFunctions: {
	[Property in keyof DateFormat]: (date: Date) => number
} = {
	year: date => date.getFullYear(),
	month: date => date.getMonth() + 1, // Starts at 0
	day: date => date.getDate(),
	hour: date => date.getHours(),
	minute: date => date.getMinutes(),
	second: date => date.getSeconds()
};

function verifyTriggerDate(trigger: BigEventTrigger): boolean {
	// Don't do the following operations if no date is specified -> save CPU time
	if (!trigger.date) {
		return true;
	}

	const date = new Date();
	for (const [timeScale, timeRange] of Object.entries(trigger.date)) {
		const dateFunc = dateFunctions[timeScale as keyof typeof dateFunctions];
		if (!dateFunc) {
			continue;
		}
		const value = dateFunc(date);
		if ((timeRange?.from ?? -1) > value || (timeRange?.to ?? 99999) < value) {
			return false;
		}
	}
	return true;
}

async function verifyOncePer(bigEvent: BigEvent, trigger: BigEventTrigger, player: Player): Promise<boolean> {
	if (!trigger.oncePer) {
		return true;
	}

	const lastDate = await LogsReadRequests.getLastEventDate(player.keycloakId, bigEvent.id);

	if (!lastDate) {
		return true;
	}

	const now = new Date();

	switch (trigger.oncePer) {
		case "year":
			return lastDate.getFullYear() !== now.getFullYear();
		case "month":
			return lastDate.getFullYear() !== now.getFullYear() || lastDate.getMonth() !== now.getMonth();
		case "week": {
			const day = now.getDay() || DAYS.SUNDAY;
			const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + DAYS.MONDAY);
			return lastDate < monday;
		}
		case "day":
			return lastDate.getFullYear() !== now.getFullYear() || lastDate.getMonth() !== now.getMonth() || lastDate.getDate() !== now.getDate();
		default:
			return true;
	}
}

/**
 * Whether the player reached the progress the trigger asks in a quest, read last as it is the slowest check
 */
async function verifyQuestSteps(trigger: BigEventTrigger, player: Player): Promise<boolean> {
	if (!trigger.questSteps) {
		return true;
	}
	const stepsDone = await getQuestProgress(player, trigger.questSteps.questId);
	return stepsDone >= (trigger.questSteps.min ?? 0) && stepsDone <= (trigger.questSteps.max ?? Number.MAX_SAFE_INTEGER);
}

/**
 * Verify whether a big event trigger is verified
 * @param bigEvent The big event
 * @param mapId The map id
 * @param player The player
 * @param trigger The big event trigger object
 */
export async function verifyTrigger(bigEvent: BigEvent, trigger: BigEventTrigger, mapId: number, player: Player): Promise<boolean> {
	// Checked in this order, the cheapest first, and stopped at the first one that fails
	const checks: (() => boolean | Promise<boolean>)[] = [
		(): boolean => !trigger.mapId || mapId === trigger.mapId,
		(): boolean => !trigger.level || player.level > trigger.level,
		(): boolean => verifyTriggerDate(trigger),
		(): boolean => !trigger.mapAttributes || trigger.mapAttributes.includes(player.getDestination()?.attribute ?? ""),
		(): Promise<boolean> => verifyOncePer(bigEvent, trigger, player),
		(): Promise<boolean> => verifyQuestSteps(trigger, player)
	];
	for (const check of checks) {
		if (!await check()) {
			return false;
		}
	}
	return true;
}

type DatePart = {
	from?: number;
	to?: number;
};

type DateFormat = {
	year?: DatePart;
	month?: DatePart;
	day?: DatePart;
	dayOfTheWeek?: DatePart;
	hour?: DatePart;
	minute?: DatePart;
	second?: DatePart;
};

/**
 * A big event trigger is a set of condition to trigger a big event (for instance, a map id, a minimum level etc...)
 */
export interface BigEventTrigger {
	mapId?: number;
	level?: number;
	date?: DateFormat;
	oncePer?: "year" | "month" | "week" | "day";
	mapAttributes?: string[];

	/**
	 * Steps of a quest the player must have completed, counted like the quest progress: an event of a quest's story
	 * waits for the steps before it and is not played again once its own step is done
	 */
	questSteps?: {
		questId: StepQuestId;
		min?: number;
		max?: number;
	};
}
