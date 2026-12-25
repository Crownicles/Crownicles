import { WebSocketConstants } from "../constants/WebSocketConstants";

/**
 * How many messages a socket may send: a reserve wide enough for an app that opens every screen at once, refilled over
 * time, unless told otherwise. Core is shared with every other player, on Discord too, so none can keep it busy alone.
 */
export class MessageQuota {
	private left: number;

	private countedAt: number | null = null;

	public constructor(
		private readonly reserve: number = WebSocketConstants.MESSAGE_RESERVE,
		private readonly perSecond: number = WebSocketConstants.MESSAGES_PER_SECOND
	) {
		this.left = reserve;
	}

	public accepts(now: number): boolean {
		const elapsedSeconds = this.countedAt === null ? 0 : Math.max(0, now - this.countedAt) / WebSocketConstants.MS_PER_SECOND;
		this.countedAt = now;
		this.left = Math.min(this.reserve, this.left + elapsedSeconds * this.perSecond);
		if (this.left < 1) {
			return false;
		}
		this.left--;
		return true;
	}
}
