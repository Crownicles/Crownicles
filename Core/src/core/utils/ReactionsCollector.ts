import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorEnded,
	ReactionCollectorReaction,
	ReactionCollectorReactPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	BlockingUtils, PlayerBlock
} from "./BlockingUtils";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { PacketUtils } from "./PacketUtils";
import { BlockingReason } from "../../../../Lib/src/constants/BlockingConstants";
import {
	REACTION_COLLECTOR_STOP_REASONS, ReactionCollectorStopPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorStopPacket";
import {
	ReactionCollectorResetTimerPacketReq,
	ReactionCollectorResetTimerPacketRes
} from "../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { keepPendingReveals } from "../appState/AppState";
import { scheduleAfterCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";

export type CollectCallback = (collector: ReactionCollectorInstance, reaction: ReactionCollectorReaction, keycloakId: string, response: CrowniclesPacket[]) => void | Promise<void>;

export type EndCallback = (collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => void | Promise<void>;

type FilterFunction = (collector: ReactionCollectorInstance, keycloakId: string, reactionIndex: number) => boolean | Promise<boolean>;

export type CollectorOptions = {
	time?: number;
	allowedPlayerKeycloakIds?: string[];
	visiblePlayerKeycloakIds?: string[];
	reactionLimit?: number;
	mainPacket?: boolean;
};

export type ReactionInfo = {
	keycloakId: string;
	reaction: {
		type: string;
		data: ReactionCollectorReaction;
	};
};

export function createDefaultFilter(allowedPlayerKeycloakIds: string[]): FilterFunction {
	return (collector, keycloakId, reactionIndex) => allowedPlayerKeycloakIds.includes(keycloakId) && collector.isValidReactionIndex(reactionIndex);
}

const collectors: Map<string, ReactionCollectorInstance> = new Map<string, ReactionCollectorInstance>();

export class ReactionCollectorInstance {
	private id!: string;

	private model: ReactionCollector;

	private readonly filter: FilterFunction;

	private _endTime: number;

	private readonly time: number;

	private readonly collectCallback?: CollectCallback;

	private readonly _context: PacketContext;

	private readonly endCallback: EndCallback;

	private readonly reactionLimit: number;

	private reactionsHistory: ReactionInfo[] = [];

	private readonly mainPacket: boolean;

	private readonly visiblePlayerKeycloakIds: string[];

	private endedByTime = false;

	private endTimeout!: NodeJS.Timeout;

	private readonly blocks: PlayerBlock[] = [];

	private readonly afterEndCallbacks: ((response: CrowniclesPacket[]) => Promise<void>)[] = [];

	public constructor(reactionCollector: ReactionCollector, context: PacketContext, collectorOptions: CollectorOptions, endCallback: EndCallback, collectCallback?: CollectCallback) {
		this.model = reactionCollector;
		this.filter = collectorOptions.allowedPlayerKeycloakIds ? createDefaultFilter(collectorOptions.allowedPlayerKeycloakIds) : (): boolean => true;
		this.time = collectorOptions.time ?? Constants.MESSAGES.COLLECTOR_TIME;
		this._endTime = Date.now() + this.time;
		this.mainPacket = collectorOptions.mainPacket ?? true;
		this.visiblePlayerKeycloakIds = collectorOptions.visiblePlayerKeycloakIds ?? (context.keycloakId ? [context.keycloakId] : []);
		this.collectCallback = collectCallback;
		this._context = context;
		this.endCallback = endCallback;
		this.reactionLimit = collectorOptions.reactionLimit ?? 1;
	}

	private _hasEnded!: boolean;

	get hasEnded(): boolean {
		return this._hasEnded;
	}

	private set hasEnded(value: boolean) {
		this._hasEnded = value;
	}

	/**
	 * Current deadline of the collector, pushed back by each timer reset unlike the one of the creation packet
	 */
	get endTime(): number {
		return this._endTime;
	}

	get hasEndedByTime(): boolean {
		return this.endedByTime;
	}

	private _creationPacket!: ReactionCollectorCreationPacket;

	get creationPacket(): ReactionCollectorCreationPacket {
		return this._creationPacket;
	}

	get context(): PacketContext {
		return this._context;
	}

	/** The players who see this collector in their pending choices: the one it was opened for, and those it involves. */
	public get visibleKeycloakIds(): readonly string[] {
		return this.visiblePlayerKeycloakIds;
	}

	private isReactionLimitReached(): boolean {
		return this.reactionsHistory.length >= this.reactionLimit && this.reactionLimit > 0;
	}

	public async react(keycloakId: string, index: number, response: CrowniclesPacket[]): Promise<void> {
		if (!this._creationPacket) {
			throw "Reaction collector has not been built yet";
		}

		if (this.hasEnded) {
			CrowniclesLogger.warn("Reaction received after the collector has ended");
			return;
		}

		const reaction = this._creationPacket.reactions[index];
		if (!await this.filter(this, keycloakId, index) || this.hasEnded) {
			return;
		}
		this.reactionsHistory.push({
			keycloakId,
			reaction
		});
		if (this.collectCallback) {
			await this.collectCallback(this, reaction.data, keycloakId, response);
		}
		if (this.isReactionLimitReached()) {
			await this.end(response);
		}
	}

	private async endByTime(): Promise<void> {
		this.endedByTime = true;
		await this.end();
	}

	public async end(response?: CrowniclesPacket[]): Promise<void> {
		const isResponseProvided = response !== undefined;
		if (this.hasEnded) {
			return;
		}
		this.hasEnded = true;
		clearTimeout(this.endTimeout);
		collectors.delete(this.id);
		const packets: CrowniclesPacket[] = response ?? [];
		packets.push(makePacket(ReactionCollectorStopPacket, {
			id: this.id,
			reason: this.endedByTime ? REACTION_COLLECTOR_STOP_REASONS.EXPIRED : REACTION_COLLECTOR_STOP_REASONS.RESOLVED
		}));
		if (this.endCallback) {
			await this.endCallback(this, packets);
		}
		for (const afterEndCallback of this.afterEndCallbacks) {
			await afterEndCallback(packets);
		}
		if (!isResponseProvided) {
			await keepPendingReveals(this._context, packets);
			PacketUtils.sendPackets(this._context, packets);
		}
	}

	private scheduleActivation(task: () => void): void {
		scheduleAfterCommit(() => new Promise<void>(resolve => {
			if (!this.hasEnded) {
				task();
			}
			resolve();
		}), error => CrowniclesLogger.errorWithObj("Failed to activate reaction collector", error));
	}

	/**
	 * Run a callback once the collector ended, by an answer or by time, after its end callback and with the packets it
	 * sends: what must follow the outcome the end callback plays
	 * @param callback
	 */
	public afterEnd(callback: (response: CrowniclesPacket[]) => Promise<void>): this {
		this.afterEndCallbacks.push(callback);
		return this;
	}

	public block(keycloakId: string, reason: BlockingReason): this {
		this.scheduleActivation(() => BlockingUtils.blockPlayerUntil(keycloakId, reason, this.endTime));
		this.blocks.push({
			keycloakId, reason
		});
		return this;
	}

	public discardUnpublished(): void {
		if (this.hasEnded) {
			return;
		}
		this.hasEnded = true;
		clearTimeout(this.endTimeout);
		collectors.delete(this.id);
		for (const block of this.blocks) {
			BlockingUtils.unblockPlayer(block.keycloakId, block.reason);
		}
	}

	public getReactionsHistory(): ReactionInfo[] {
		return this.reactionsHistory;
	}

	public getFirstReaction(): ReactionInfo | null {
		return this.reactionsHistory.length !== 0 ? this.reactionsHistory[0] : null;
	}

	public build(): ReactionCollectorCreationPacket {
		if (this._creationPacket) {
			throw "Reaction collector has already been built";
		}

		this.id = RandomUtils.crowniclesRandom.uuid4();
		this._creationPacket = makePacket(ReactionCollectorCreationPacket, this.model.creationPacket(this.id, this.endTime, this.mainPacket));
		this.scheduleActivation(() => {
			collectors.set(this.id, this);
			this.endTimeout = setTimeout(this.endByTime.bind(this), this.endTime - Date.now());
		});
		return this._creationPacket;
	}

	public isValidReactionIndex(index: number): boolean {
		return index >= 0 && index < this._creationPacket.reactions.length;
	}

	/**
	 * Push the deadline back, and the one of the blocks of the collector along: a player freed while the collector still
	 * runs could start a second flow next to it
	 */
	public resetTimer(): void {
		this._endTime = Date.now() + this.time;
		for (const block of this.blocks) {
			BlockingUtils.extendBlock(block, this._endTime);
		}
		clearTimeout(this.endTimeout);
		this.endTimeout = setTimeout(this.endByTime.bind(this), this._endTime - Date.now());
	}
}

export abstract class ReactionCollectorController {
	public static discardUnpublishedCollectors(packets: readonly CrowniclesPacket[]): void {
		for (const packet of packets) {
			if (packet instanceof ReactionCollectorCreationPacket) {
				collectors.get(packet.id)?.discardUnpublished();
			}
		}
	}

	/**
	 * The collector a creation packet started, while it runs
	 * @param creationPacket
	 */
	public static getRunning(creationPacket: ReactionCollectorCreationPacket): ReactionCollectorInstance | null {
		const collector = collectors.get(creationPacket.id);
		return collector && !collector.hasEnded ? collector : null;
	}

	public static async reactPacket(response: CrowniclesPacket[], packet: ReactionCollectorReactPacket): Promise<void> {
		const collector = collectors.get(packet.id);
		if (!collector || collector.hasEnded) {
			const packet: ReactionCollectorEnded = makePacket(ReactionCollectorEnded, {});
			response.push(packet);
		}
		else {
			await collector.react(packet.keycloakId, packet.reactionIndex, response);
		}
	}

	public static resetTimer(response: CrowniclesPacket[], packet: ReactionCollectorResetTimerPacketReq): void {
		const collector = collectors.get(packet.reactionCollectorId);
		if (collector && !collector.hasEnded) {
			collector.resetTimer();
			response.push(makePacket(ReactionCollectorResetTimerPacketRes, {
				reactionCollectorId: packet.reactionCollectorId,
				endTime: collector.endTime
			}));
		}
	}

	public static getCollectorsOfPlayer(keycloakId: string): ReactionCollectorInstance[] {
		const result: ReactionCollectorInstance[] = [];
		for (const collector of collectors.values()) {
			if (!collector.hasEnded && collector.visibleKeycloakIds.includes(keycloakId)) {
				result.push(collector);
			}
		}
		return result;
	}
}
