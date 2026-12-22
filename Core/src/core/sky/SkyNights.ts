/*
 * Days and nights of the game, in the local time of the server like the rest of the game. A night is named after the
 * day it starts on: the night of the 21st runs from the 21st at 21:00 to the 22nd at 06:00
 */
import { PlantConstants } from "../../../../Lib/src/constants/PlantConstants";

const HOUR_AFTERNOON = 13;

export function addDays(day: Date, days: number): Date {
	const result = new Date(day);
	result.setDate(result.getDate() + days);
	return result;
}

export function startOfDay(date: Date): Date {
	const result = new Date(date);
	result.setHours(0, 0, 0, 0);
	return result;
}

/**
 * Local calendar date, as YYYY-MM-DD
 */
export function dayKey(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

export function isNight(date: Date): boolean {
	const hour = date.getHours();
	return hour >= PlantConstants.NIGHT_THRESHOLDS.EVENING || hour < PlantConstants.NIGHT_THRESHOLDS.MORNING;
}

export type GameNight = {
	day: Date;
	start: Date;
	end: Date;
};

/**
 * The night starting on the given day
 */
export function nightOfDay(day: Date): GameNight {
	const start = startOfDay(day);
	start.setHours(PlantConstants.NIGHT_THRESHOLDS.EVENING);
	const end = startOfDay(addDays(day, 1));
	end.setHours(PlantConstants.NIGHT_THRESHOLDS.MORNING);
	return {
		day: startOfDay(day), start, end
	};
}

/**
 * The first night starting after the given time
 */
export function nextNightAfter(date: Date): GameNight {
	const tonight = nightOfDay(date);
	return date < tonight.start ? tonight : nightOfDay(addDays(date, 1));
}

/**
 * The night during which, or closest after or before which, a moment of the sky is seen: the night holding it, else the
 * night before for a morning moment, else the coming night
 */
export function closestNight(date: Date): GameNight {
	const hour = date.getHours();
	return nightOfDay(hour < HOUR_AFTERNOON ? addDays(date, -1) : date);
}
