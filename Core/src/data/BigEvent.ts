import { DataControllerNumber } from "./DataController";
import { Data } from "./Data";
import {
	BigEventTrigger, verifyTrigger
} from "./events/BigEventTrigger";
import { Possibility } from "./events/Possibility";
import Player from "../core/database/game/models/Player";
import { RandomUtils } from "../../../Lib/src/utils/RandomUtils";
import { verifyPossibilityCondition } from "./events/PossibilityCondition";
import { LogsReadRequests } from "../core/database/logs/LogsReadRequests";
import { PossibilityOutcome } from "./events/PossibilityOutcome";
import { EventTraces } from "./events/EventTraces";

export class BigEvent extends Data<number> {
	/**
	 * The big event triggers
	 */
	public readonly triggers!: BigEventTrigger[];

	/**
	 * The big event possibilities
	 */
	private readonly possibilities!: { [key: string]: Possibility };

	/**
	 * Big event tags
	 */
	public declare readonly tags: string[];

	/**
	 * The possibility condition is checked to choose to allow the possibility or not
	 * @param player
	 * @param shownIntroVariant - The trace of the event the intro of this occurrence shows, if any
	 */
	public async getPossibilities(player: Player, shownIntroVariant?: string): Promise<[string, Possibility][]> {
		const possibilities: [string, Possibility][] = [];

		for (const entry of Object.entries(this.possibilities)) {
			const possibility = entry[1];
			if (!possibility.condition || await verifyPossibilityCondition(possibility.condition, player, shownIntroVariant)) {
				possibilities.push(entry);
			}
		}

		return possibilities;
	}

	/**
	 * The intro variant the last outcome of this event left or kept for the player (it lasts until an outcome removes it), if the event still has it
	 * @param player
	 */
	public async getIntroVariant(player: Player): Promise<string | undefined> {
		const leftIntroVariants = this.getLeftIntroVariants();

		// Most events have no variant: they never read the logs
		if (leftIntroVariants.size === 0) {
			return undefined;
		}

		// A variant removed from the event since it was logged is ignored
		const loggedVariant = await LogsReadRequests.getLastEventIntroVariant(player.keycloakId, this.id);
		return loggedVariant && leftIntroVariants.has(loggedVariant) ? loggedVariant : undefined;
	}

	/**
	 * The traces the player carries for this occurrence of the event: its own, which its intro shows, and the one of
	 * each other event its outcomes read, as their own event keeps it
	 * @param player
	 */
	public async getTraces(player: Player): Promise<EventTraces> {
		const [shownIntroVariant, ...otherEventTraces] = await Promise.all([
			this.getIntroVariant(player),
			...this.getReadTraceEventIds().map(async eventId => {
				// An event removed since the outcome was written leaves no trace, like a variant removed from its event
				const trace = await BigEventDataController.instance.getById(eventId)?.getIntroVariant(player);
				return [eventId, trace] as const;
			})
		]);
		return new EventTraces(shownIntroVariant, new Map(otherEventTraces.filter((entry): entry is readonly [number, string] => entry[1] !== undefined)));
	}

	private getOutcomes(): PossibilityOutcome[] {
		return Object.values(this.possibilities).flatMap(possibility => Object.values(possibility.outcomes));
	}

	/**
	 * An outcome of the event, if the event still has it
	 * @param possibilityId
	 * @param outcomeId
	 */
	public getOutcome(possibilityId: string, outcomeId: string): PossibilityOutcome | undefined {
		return this.possibilities[possibilityId]?.outcomes[outcomeId];
	}

	/**
	 * The intro variants the outcomes of this event leave: its traces
	 */
	private getLeftIntroVariants(): Set<string> {
		return new Set(this.getOutcomes().map(outcome => outcome.introVariant)
			.filter((variant): variant is string => variant !== undefined));
	}

	/**
	 * The other events whose trace the outcomes of this event ask for or exclude
	 */
	private getReadTraceEventIds(): number[] {
		return [
			...new Set(this.getOutcomes()
				.flatMap(outcome => [...outcome.requirements?.traces ?? [], ...outcome.requirements?.excludedTraces ?? []])
				.map(trace => trace.eventId))
		];
	}
}

export class BigEventDataController extends DataControllerNumber<BigEvent> {
	static readonly instance: BigEventDataController = new BigEventDataController("events");

	private globalEvents: BigEvent[] | null = null;

	private mapEvents: Map<number, BigEvent[]> = new Map();

	newInstance(): BigEvent {
		return new BigEvent();
	}

	/**
	 * Get events for this player on this map but don't check the triggers
	 * @param mapId
	 */
	public getEventsNotFiltered(mapId: number): BigEvent[] {
		const globalEvents = this.globalEvents ?? this.getValuesArray().filter(event => event.triggers?.filter(trigger => trigger.mapId).length === 0);
		this.globalEvents = globalEvents;

		let mapEvents = this.mapEvents.get(mapId);
		if (!mapEvents) {
			mapEvents = this.getValuesArray().filter(event => event.triggers?.filter(trigger => trigger.mapId === mapId).length !== 0);
			this.mapEvents.set(mapId, mapEvents);
		}

		return globalEvents.concat(mapEvents);
	}

	/**
	 * Get available events for this player on this map
	 * @param mapId
	 * @param player
	 */
	public async getAvailableEvents(mapId: number, player: Player): Promise<BigEvent[]> {
		const possibleBigEvents = this.getEventsNotFiltered(mapId);
		const possibleBigEventsFiltered = [];

		for (const possibleBigEvent of possibleBigEvents) {
			for (const trigger of possibleBigEvent.triggers) {
				if (await verifyTrigger(possibleBigEvent, trigger, mapId, player)) {
					possibleBigEventsFiltered.push(possibleBigEvent);
					break;
				}
			}
		}

		return possibleBigEventsFiltered;
	}

	/**
	 * Get a random event on the map
	 * @param mapId
	 * @param player
	 */
	public async getRandomEvent(mapId: number, player: Player): Promise<BigEvent | null> {
		const possibleEvents = await this.getAvailableEvents(mapId, player);

		if (possibleEvents.length === 0) {
			return null;
		}
		return RandomUtils.crowniclesRandom.pick(possibleEvents);
	}
}
