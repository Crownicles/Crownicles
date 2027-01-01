import { useSyncExternalStore } from "react";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { FightResumeReq } from "ws-packets/src/fromClient/FightReq";
import {
	FightIntroductionRes, FightStatusRes, FightLogRes, FightEndRes, FightRewardRes, FightWaitRes, FightErrorRes, FightResumeRes, FightMonsterRewardRes
} from "ws-packets/src/fromServer/fight/FightRes";
import {
	FightIntroduction, FightStatus, FightLogEntry, FightEnd, FightReward, FightError, FIGHT_ERRORS, MonsterReward
} from "ws-packets/src/objects/Fight";
import { reportEventStore } from "@/src/collectors/ReportEventStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { gameServicesStore } from "@/src/gameServices/GameServices";

type Listener = () => void;
export type FightLogRecord = {
	sequence: number; entry: FightLogEntry; before?: FightStatus; after?: FightStatus;
};
export type FightSnapshot = {
	introduction: FightIntroduction | null;
	status: FightStatus | null;
	logs: FightLogRecord[];
	result: FightEnd | null;
	reward: FightReward | null;
	monsterReward: MonsterReward | null;
	error: FightError | null;
	visible: boolean;

	/** The story which led to the fight is still being read: the fight has begun, but opens after it. */
	behindStory: boolean;
	waiting: boolean;
	playedSequence: number;

	/** The app took the fight up on its way: what came before was told elsewhere, and is not sent again. */
	resumed: boolean;
};
const EMPTY_FIGHT: FightSnapshot = {
	introduction: null, status: null, logs: [], result: null, reward: null, monsterReward: null, error: null, visible: false, behindStory: false, waiting: false, playedSequence: 0, resumed: false
};

class FightStore {
	private snapshot: FightSnapshot = EMPTY_FIGHT;

	private sequence = 0;

	private sessionVersion = 0;

	private readonly listeners = new Set<Listener>();

	public constructor() {
		const client = WebSocketClient.getInstance();
		client.registerPushedPacketHandler<FightIntroductionRes>(FightIntroductionRes.wireName, packet => this.introduce(packet.introduction));
		client.registerPushedPacketHandler<FightStatusRes>(FightStatusRes.wireName, packet => this.updateStatus(packet.status));
		client.registerPushedPacketHandler<FightLogRes>(FightLogRes.wireName, packet => this.addLog(packet.entry));
		client.registerPushedPacketHandler<FightWaitRes>(FightWaitRes.wireName, () => this.update({ waiting: true }));
		client.registerPushedPacketHandler<FightEndRes>(FightEndRes.wireName, packet => this.finish(packet.result));
		client.registerPushedPacketHandler<FightRewardRes>(FightRewardRes.wireName, packet => this.reward(packet.reward));
		client.registerPushedPacketHandler<FightMonsterRewardRes>(FightMonsterRewardRes.wireName, packet => this.update({ monsterReward: packet.reward }));
		client.registerPushedPacketHandler<FightErrorRes>(FightErrorRes.wireName, packet => this.fail(packet.error));
	}

	private finish(result: FightEnd): void {
		this.update({
			result, waiting: false, visible: true, behindStory: false
		});

		// A friendly fight counts for nothing, platform achievements included.
		if (this.snapshot.introduction?.friendly) {
			return;
		}
		gameServicesStore.recordFightEnd(result).catch((error: unknown): void => {
			console.warn("Unable to record the PvP achievement:", error);
		});
	}

	/** A reward belongs to the fight on screen: once its result was put away, a late reward has nothing left to reopen. */
	private reward(reward: FightReward): void {
		if (!this.snapshot.introduction && !this.snapshot.result) {
			return;
		}
		this.update({
			reward, waiting: false, visible: true, behindStory: false
		});
	}

	/**
	 * Only a fight that already started deserves the battle screen: declining is the player's own
	 * doing, and a refused launch belongs to the arena that asked for it.
	 */
	private fail(error: FightError): void {
		if (error === FIGHT_ERRORS.REFUSED) {
			this.reset();
			return;
		}
		this.update({
			error, waiting: false, visible: error === FIGHT_ERRORS.BUGGED, behindStory: false
		});
	}

	private introduce(introduction: FightIntroduction): void {
		if (this.snapshot.introduction?.fightId !== introduction.fightId) {
			this.snapshot = EMPTY_FIGHT;
		}

		// The game starts the fight of an event as it tells what led to it: the story comes first.
		const behindStory = Boolean(introduction.opponent.monsterId) && reportEventStore.getSnapshot() !== null && !this.snapshot.visible;
		this.update({
			introduction, visible: !behindStory, behindStory, error: null
		});
	}

	private addLog(entry: FightLogEntry): void {
		if (entry.fightId !== this.snapshot.introduction?.fightId) {
			return;
		}
		const record: FightLogRecord = {
			sequence: ++this.sequence, entry, ...this.snapshot.status ? { before: this.snapshot.status } : {}, ...entry.stateAfter ? { after: entry.stateAfter } : {}
		};

		// Told behind the back of a player who closed the fight, a blow is over; behind a story, it waits to be seen.
		this.update({
			logs: [...this.snapshot.logs, record],
			...entry.stateAfter ? { status: entry.stateAfter } : {},
			...!this.snapshot.visible && !this.snapshot.behindStory ? { playedSequence: record.sequence } : {}
		});
	}

	private updateStatus(status: FightStatus): void {
		if (status.fightId !== this.snapshot.introduction?.fightId) {
			return;
		}
		const logs = this.snapshot.logs.map((record, index, records) => index === records.length - 1 && !record.after
			? {
				...record, after: status
			}
			: record);
		const joinedOnTheWay = !this.snapshot.status && logs.length === 0 && status.numberOfTurn > 1;
		this.update({
			status, logs, waiting: !status.activeFighter.isSelf, resumed: this.snapshot.resumed || joinedOnTheWay
		});
	}

	private update(update: Partial<FightSnapshot>): void {
		this.snapshot = {
			...this.snapshot, ...update
		};
		for (const listener of this.listeners) {
			listener();
		}
	}

	public readonly subscribe = (listener: Listener): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): FightSnapshot => this.snapshot;

	public readonly show = (): void => this.update({
		visible: true, behindStory: false
	});

	public readonly markPlayed = (fightId: string, sequence: number): void => {
		if (fightId !== this.snapshot.introduction?.fightId) {
			return;
		}
		if (sequence <= this.snapshot.playedSequence) {
			return;
		}
		this.update({ playedSequence: sequence });
	};

	public readonly reset = (): void => {
		this.sessionVersion++;
		this.snapshot = EMPTY_FIGHT;
		this.update({});
	};

	public readonly syncCurrent = (): void => {
		const sessionVersion = this.sessionVersion;
		WebSocketClient.getInstance().sendPacket(makeFromClientPacket(FightResumeReq, {}), {
			[FightResumeRes.wireName]: (packet: FightResumeRes): void => {
				if (sessionVersion !== this.sessionVersion) {
					return;
				}
				if (packet.active) {
					return;
				}
				if (this.snapshot.result || this.snapshot.error) {
					return;
				}
				this.reset();
			}
		});
	};
}

export const fightStore = new FightStore();

/** A fight that started and has neither ended nor failed: it can only be resumed. */
export function isFightOngoing(fight: FightSnapshot): boolean {
	return Boolean(fight.introduction && !fight.result && !fight.error);
}

export function useFight(): FightSnapshot {
	return useSyncExternalStore(fightStore.subscribe, fightStore.getSnapshot, fightStore.getSnapshot);
}

/** Whether a fight holds the player, on screen or about to open once its story is read: nothing else may slip in between. */
export function useFightHolds(): boolean {
	const {
		visible, behindStory
	} = useFight();
	return visible || behindStory;
}
