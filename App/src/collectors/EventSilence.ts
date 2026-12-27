import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { BIG_EVENT_DATA_KINDS } from "ws-packets/src/fromServer/collectors";

/**
 * Whether the player let the last big event run out. "Do nothing" sends the same possibility as the end of the
 * countdown, so its result alone does not say it: what is touched on this phone does.
 */
class EventSilence {
	private asked = false;

	private answered = false;

	public readonly ask = ({ data }: Pick<ReactionCollectorCreation, "data">): void => {
		if (data.type === BIG_EVENT_DATA_KINDS.COLLECTOR) {
			this.asked = true;
			this.answered = false;
		}
	};

	public readonly answer = ({ data }: Pick<ReactionCollectorCreation, "data">): void => {
		if (data.type === BIG_EVENT_DATA_KINDS.COLLECTOR) {
			this.answered = true;
		}
	};

	/** Never claimed of an event this session has not shown: the player may have answered it before. */
	public readonly isKept = (): boolean => this.asked && !this.answered;

	public readonly reset = (): void => {
		this.asked = false;
		this.answered = false;
	};
}

export const eventSilence = new EventSilence();
