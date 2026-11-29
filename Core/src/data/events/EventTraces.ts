/**
 * A trace of another event: the intro variant one of its outcomes left (`introVariant`) and none removed since
 */
export type EventTraceReference = {
	eventId: number;
	introVariant: string;
};

/**
 * The traces a player carries, as read by one occurrence of a big event: the trace of the event itself, shown by its
 * intro, and the trace of each other event its outcomes read. Only the event that leaves a trace can remove it:
 * the others only read it
 */
export class EventTraces {
	/**
	 * A player who carries no trace
	 */
	static readonly NONE = new EventTraces();

	/**
	 * @param shownIntroVariant - The trace of the event being played, which the intro of this occurrence shows
	 * @param otherEventTraces - The trace of each other event the outcomes read, by event id (none when the player carries none)
	 */
	constructor(
		readonly shownIntroVariant?: string,
		private readonly otherEventTraces: ReadonlyMap<number, string> = new Map()
	) {}

	/**
	 * Whether the player carries this trace of another event
	 * @param trace - The event and the intro variant its outcome leaves
	 */
	public carries(trace: EventTraceReference): boolean {
		return this.otherEventTraces.get(trace.eventId) === trace.introVariant;
	}
}
