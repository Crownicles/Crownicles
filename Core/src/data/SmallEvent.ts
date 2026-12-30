import { DataControllerString } from "./DataController";
import { Data } from "./Data";
import Player from "../core/database/game/models/Player";
import {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import { PlayerActiveObjects } from "../core/database/game/models/PlayerActiveObjects";
import { Model } from "sequelize";
import { Scenery } from "../../../Lib/src/types/Biome";
import {
	Locked, LockKey
} from "../../../Lib/src/locks/withLockedEntities";
import { importCompiledFolderExports } from "../core/utils/DynamicImportUtils";

export class SmallEvent extends Data<string> {
	public readonly rarity!: number;

	private readonly properties!: { [key: string]: unknown };

	getProperties<T>(): T {
		return <T> this.properties;
	}
}

/**
 * The report a small event is executed in: the packets answered to the player, the context of their command and their
 * active objects, read once for the eligibility of every small event and the execution of the chosen one
 */
export type SmallEventExecutionContext = {
	response: CrowniclesPacket[];
	context: PacketContext;
	playerActiveObjects: PlayerActiveObjects;

	/**
	 * Sceneries around the player, that the report writes on the packets of the response: only needed by a small event
	 * that sends a packet later on its own
	 */
	sceneries?: Scenery[];

	/**
	 * Outcome forced by the test command executing the small event
	 */
	testArgs?: string[];
};

export type CanBeExecutedLike = (player: Player, playerActiveObjects: PlayerActiveObjects) => boolean | Promise<boolean>;

/**
 * The report executes the small event with the player locked together with their missions
 */
export type ExecuteSmallEventLike = (player: Locked<Player>, execution: SmallEventExecutionContext) => void | Promise<void>;

/**
 * Rows a small event mutates besides the player and their missions (e.g. the player's home)
 */
export type AdditionalLockKeysLike = (player: Player) => Promise<LockKey<Model>[]>;

/**
 * Whether an eligible small event must be chosen instead of drawing one at random
 */
export type IsGuaranteedLike = (player: Player) => Promise<boolean>;

/**
 * How many times more often than its rarity a small event is drawn for the player right now
 */
export type GetWeightMultiplierLike = (player: Player) => Promise<number>;

export type SmallEventFuncs = {
	canBeExecuted: CanBeExecutedLike;
	executeSmallEvent: ExecuteSmallEventLike;

	/**
	 * Locked together with the player and their missions before the small event runs, so that the
	 * whole lock set keeps the canonical order
	 */
	getAdditionalLockKeys?: AdditionalLockKeysLike;

	/**
	 * Checked on the eligible small events before the random draw: the first guaranteed one is chosen
	 */
	isGuaranteed?: IsGuaranteedLike;

	getWeightMultiplier?: GetWeightMultiplierLike;
};

type SmallEventModule = {
	smallEventFuncs?: SmallEventFuncs;
};

export class SmallEventDataController extends DataControllerString<SmallEvent> {
	static readonly instance: SmallEventDataController = new SmallEventDataController("smallEvents");

	private static smallEventsFunctionsCache: Map<string, SmallEventFuncs>;

	public static async loadSmallEventsFunctions(): Promise<void> {
		// The helper files of the folder are not small events: they don't export smallEventFuncs
		SmallEventDataController.smallEventsFunctionsCache = await importCompiledFolderExports(
			"core/smallEvents",
			(smallEventModule: SmallEventModule) => smallEventModule.smallEventFuncs
		);
	}

	public static getSmallEventFunction(id: string): SmallEventFuncs | undefined {
		return SmallEventDataController.smallEventsFunctionsCache.get(id);
	}

	newInstance(): SmallEvent {
		return new SmallEvent();
	}

	getKeys(): string[] {
		return Array.from(SmallEventDataController.smallEventsFunctionsCache.keys());
	}
}
