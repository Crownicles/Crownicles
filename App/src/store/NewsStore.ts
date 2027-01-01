import {
	useEffect, useSyncExternalStore
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
	AFFECTION_NEWS, AffectionNews, AffectionNewsRes, DebtRepayableRes, PlayerDeathRes
} from "ws-packets/src/fromServer/character/AffectionRes";
import { QuestUpdatedRes } from "ws-packets/src/fromServer/missions/QuestUpdatedRes";
import { ReportDestinationRes } from "ws-packets/src/fromServer/report/ReportDestinationRes";
import { ALTERATION_END_CAUSES } from "ws-packets/src/objects/Affection";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, GameEntity, gameKey
} from "@/src/store/GameEntities";

type RandomDestination = NonNullable<ReportDestinationRes["randomDestination"]>;

export type News =
	| {
		kind: "affection"; news: AffectionNews;
	}
	| {
		kind: "quest"; update: QuestUpdatedRes;
	}
	| {
		kind: "randomDestination"; destination: RandomDestination;
	}
	| {
		kind: "unansweredDestination"; mapId: number;
	}
	| { kind: "debtRepayable" };

export type QueuedNews = {
	id: number; news: News;
};

/** Ends the screen that caused them already tells: the doctor, and the ways out the player pressed themself. */
const ENDS_TOLD_ELSEWHERE: ReadonlySet<string> = new Set([
	ALTERATION_END_CAUSES.DOCTOR,
	ALTERATION_END_CAUSES.FORCED_WAKE,
	ALTERATION_END_CAUSES.SET_OFF
]);

function worthTelling(news: AffectionNews): boolean {
	return news.type !== AFFECTION_NEWS.ENDED || !ENDS_TOLD_ELSEWHERE.has(news.cause);
}

/** What Core tells of the character on its own, each told once and in turn: one action can bring several. */
class NewsStore {
	private queue: readonly QueuedNews[] = [];

	private nextId = 0;

	private readonly listeners = new Set<() => void>();

	public constructor() {
		const client = WebSocketClient.getInstance();
		client.registerPushedPacketHandler<AffectionNewsRes>(AffectionNewsRes.wireName, ({
			news, self
		}) => {
			if (self && worthTelling(news)) {
				this.push({
					kind: "affection", news
				});
			}
		});
		client.registerPushedPacketHandler<QuestUpdatedRes>(QuestUpdatedRes.wireName, update => {
			if (update.self) {
				this.push({
					kind: "quest", update
				});
			}
		});
		client.registerPushedPacketHandler<ReportDestinationRes>(ReportDestinationRes.wireName, ({
			randomDestination, unansweredDestination
		}) => {
			if (randomDestination) {
				this.push({
					kind: "randomDestination", destination: randomDestination
				});
			}
			if (unansweredDestination) {
				this.push({
					kind: "unansweredDestination", mapId: unansweredDestination.mapId
				});
			}
		});
		client.registerPushedPacketHandler<DebtRepayableRes>(DebtRepayableRes.wireName, ({ self }) => {
			if (self) {
				this.push({ kind: "debtRepayable" });
			}
		});
	}

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): QueuedNews | null => this.queue[0] ?? null;

	public readonly told = (id: QueuedNews["id"]): void => this.set(this.queue.filter(queued => queued.id !== id));

	/** The news of a session are not those of the next one. */
	public readonly reset = (): void => this.set([]);

	private push(news: News): void {
		this.set([
			...this.queue, {
				id: this.nextId, news
			}
		]);
		this.nextId++;
	}

	private set(queue: readonly QueuedNews[]): void {
		this.queue = queue;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const newsStore = new NewsStore();

export function useNews(): QueuedNews | null {
	return useSyncExternalStore(newsStore.subscribe, newsStore.getSnapshot, newsStore.getSnapshot);
}

/** What each of these packets made obsolete, whether or not it is announced. */
const STALE_ENTITIES: readonly (readonly [string, readonly GameEntity[]])[] = [
	[AffectionNewsRes.wireName, [GAME_ENTITIES.REPORT, GAME_ENTITIES.PROFILE]],
	[PlayerDeathRes.wireName, [GAME_ENTITIES.PROFILE, GAME_ENTITIES.REPORT]],
	[QuestUpdatedRes.wireName, [GAME_ENTITIES.MISSIONS]],

	// The travel only starts once the question is closed: what was asked again as it closed still shows the road before.
	[ReportDestinationRes.wireName, [GAME_ENTITIES.REPORT]]
];

/** Keeps the screens in step with what happens to the character, wherever the player is. */
export function useNewsRefresh(): void {
	const queryClient = useQueryClient();
	useEffect(() => {
		const client = WebSocketClient.getInstance();
		const unregister = STALE_ENTITIES.map(([wireName, entities]) => client.registerPushedPacketHandler(wireName, () => {
			for (const entity of entities) {
				queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error);
			}
		}));
		return (): void => unregister.forEach(stop => stop());
	}, [queryClient]);
}
