import {
	DataTypes, QueryInterface, QueryTypes, Transaction
} from "sequelize";

/*
 * The identifiers are written here instead of being read from `Effect`, so that this migration keeps
 * migrating the same rows even if the alterations change later
 */
const AFFECTION_IDS = [
	"hurt",
	"injured",
	"sick",
	"starving",
	"burning",
	"freezing",
	"lost",
	"confounded",
	"drunk",
	"scared"
] as const;

const NO_ALTERATION_ID = "none";

const MINUTE_MS = 60_000;

// Origin of the timestamps, as a date of the database (the dates of the players are stored in its time zone)
const EPOCH = "1970-01-01 00:00:00";

type AlteredPlayerRow = {
	id: number;
	effectId: string;
	effectEndDate: Date;
	effectDuration: number | null;
	startTravelDate: Date;
	insideCity: boolean | number;
	cityArrivalDate: Date | null;
};

type AlteredPlayerTimestamps = Pick<AlteredPlayerRow, "id" | "effectId" | "effectDuration" | "insideCity"> & {
	effectEndTime: number | string;
	startTravelTime: number | string;
	cityArrivalTime: number | string | null;
};

function toAlteredPlayerRow(timestamps: AlteredPlayerTimestamps): AlteredPlayerRow {
	return {
		id: timestamps.id,
		effectId: timestamps.effectId,
		effectDuration: timestamps.effectDuration,
		insideCity: timestamps.insideCity,
		effectEndDate: new Date(Number(timestamps.effectEndTime)),
		startTravelDate: new Date(Number(timestamps.startTravelTime)),
		cityArrivalDate: timestamps.cityArrivalTime === null ? null : new Date(Number(timestamps.cityArrivalTime))
	};
}

type PlayerUpdate = {
	effectEndDate: Date;
	startTravelDate: Date;
	cityArrivalDate: Date | null;
	affection: {
		id: string;
		startDate: Date;
		endDate: Date;
	} | null;
};

/**
 * Where the travel of a player stands once their affection leaves the activity column, like `TravelTime.removeEffect`
 * at the date of the migration: the remaining time of the affection stops pausing the travel, and the part already
 * spent under it no longer delays the trip nor the city stay
 * @param row
 * @param now
 */
export function computeAffectionMove(row: AlteredPlayerRow, now: number): PlayerUpdate {
	const effectEnd = row.effectEndDate.valueOf();
	const effectDuration = (row.effectDuration ?? 0) * MINUTE_MS;
	const remaining = Math.max(effectEnd - now, 0);
	const isTravelling = row.startTravelDate.valueOf() !== 0;
	const insideCity = Boolean(row.insideCity);

	// Time travel to the end of the affection (the remaining time stops pausing the travel)
	const effectEndAfterTimeTravel = effectEnd - remaining;
	let startTravel = row.startTravelDate.valueOf();
	let cityArrival = row.cityArrivalDate?.valueOf() ?? null;
	if (isTravelling) {
		startTravel = Math.max(startTravel - remaining, 0);
	}
	else if (insideCity && cityArrival !== null) {
		cityArrival -= remaining;
	}

	// Only the part of the affection overlapping the travel delayed it
	if (isTravelling) {
		const clampedEffectEnd = Math.max(effectEndAfterTimeTravel, startTravel);
		const overlap = Math.min(effectDuration, clampedEffectEnd - startTravel);
		startTravel += overlap;
	}

	// Like a trip, a city stay does not earn the time spent under the affection
	if (insideCity && cityArrival !== null) {
		const overlapStart = Math.max(effectEndAfterTimeTravel - effectDuration, cityArrival);
		const overlapEnd = Math.min(effectEndAfterTimeTravel, now);
		cityArrival += Math.max(overlapEnd - overlapStart, 0);
	}

	return {
		effectEndDate: new Date(effectEndAfterTimeTravel),
		startTravelDate: new Date(startTravel),
		cityArrivalDate: cityArrival === null ? null : new Date(cityArrival),
		affection: remaining > 0
			? {
				id: row.effectId,
				startDate: new Date(effectEnd - effectDuration),
				endDate: row.effectEndDate
			}
			: null
	};
}

const AFFECTION_COLUMNS = {
	affectionId: {
		type: DataTypes.STRING(32), // eslint-disable-line new-cap
		allowNull: false,
		defaultValue: NO_ALTERATION_ID
	},
	affectionStartDate: {
		type: DataTypes.DATE,
		allowNull: true,
		defaultValue: null
	},
	affectionEndDate: {
		type: DataTypes.DATE,
		allowNull: true,
		defaultValue: null
	},
	affectionLastsUntilTrigger: {
		type: DataTypes.BOOLEAN,
		allowNull: false,
		defaultValue: false
	},
	affectionHealthLost: {
		type: DataTypes.INTEGER,
		allowNull: false,
		defaultValue: 0
	},
	affectionInheritedFrom: {
		type: DataTypes.STRING(128), // eslint-disable-line new-cap
		allowNull: true,
		defaultValue: null
	}
};

/**
 * A column is committed as soon as it is added: a migration stopped halfway only adds the missing ones when run again
 */
async function addAffectionColumns(context: QueryInterface): Promise<void> {
	const existingColumns = await context.describeTable("players");
	for (const [name, definition] of Object.entries(AFFECTION_COLUMNS)) {
		if (!(name in existingColumns)) {
			await context.addColumn("players", name, definition);
		}
	}
}

/**
 * The rest of the affection no longer pauses the trip: the player arrives earlier by as much. The notification of the
 * arrival follows, as this migration does not go through the hook of the model scheduling it
 */
async function advanceArrivalNotification(context: QueryInterface, row: AlteredPlayerRow, now: number, transaction: Transaction): Promise<void> {
	const remaining = row.effectEndDate.valueOf() - now;
	if (row.startTravelDate.valueOf() === 0 || remaining <= 0) {
		return;
	}
	await context.sequelize.query(`
		UPDATE scheduled_report_notifications
		SET scheduledAt = scheduledAt - INTERVAL :remaining * 1000 MICROSECOND
		WHERE playerId = :id
	`, {
		transaction,
		replacements: {
			id: row.id, remaining
		}
	});
}

/**
 * Move the affections of the `effectId` column to the new affection slot, with their remaining time
 */
async function moveAffectionsToTheirSlot(context: QueryInterface, transaction: Transaction): Promise<void> {
	/*
	 * The dates are read and written as milliseconds since the epoch, computed by the database in its own time zone: raw
	 * dates would be read and written in the time zone of the process
	 */
	const rows = await context.sequelize.query<AlteredPlayerTimestamps>(`
		SELECT id, effectId, effectDuration, insideCity,
		       TIMESTAMPDIFF(MICROSECOND, :epoch, effectEndDate) DIV 1000 AS effectEndTime,
		       TIMESTAMPDIFF(MICROSECOND, :epoch, startTravelDate) DIV 1000 AS startTravelTime,
		       TIMESTAMPDIFF(MICROSECOND, :epoch, cityArrivalDate) DIV 1000 AS cityArrivalTime
		FROM players
		WHERE effectId IN (:affectionIds)
		  AND effectEndDate IS NOT NULL
	`, {
		replacements: {
			affectionIds: AFFECTION_IDS,
			epoch: EPOCH
		},
		type: QueryTypes.SELECT,
		transaction
	});
	const now = Date.now();
	for (const timestamps of rows) {
		const row = toAlteredPlayerRow(timestamps);
		const update = computeAffectionMove(row, now);

		await context.sequelize.query(`
			UPDATE players
			SET effectId = :noAlteration,
			    effectDuration = 0,
			    effectEndDate = :epoch + INTERVAL :effectEndTime * 1000 MICROSECOND,
			    startTravelDate = :epoch + INTERVAL :startTravelTime * 1000 MICROSECOND,
			    cityArrivalDate = :epoch + INTERVAL :cityArrivalTime * 1000 MICROSECOND,
			    affectionId = :affectionId,
			    affectionStartDate = :epoch + INTERVAL :affectionStartTime * 1000 MICROSECOND,
			    affectionEndDate = :epoch + INTERVAL :affectionEndTime * 1000 MICROSECOND
			WHERE id = :id
		`, {
			transaction,
			replacements: {
				id: row.id,
				epoch: EPOCH,
				noAlteration: NO_ALTERATION_ID,
				effectEndTime: update.effectEndDate.valueOf(),
				startTravelTime: update.startTravelDate.valueOf(),
				cityArrivalTime: update.cityArrivalDate?.valueOf() ?? null,
				affectionId: update.affection?.id ?? NO_ALTERATION_ID,
				affectionStartTime: update.affection?.startDate.valueOf() ?? null,
				affectionEndTime: update.affection?.endDate.valueOf() ?? null
			}
		});

		await advanceArrivalNotification(context, row, now, transaction);
	}
}

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await addAffectionColumns(context);

	// All players or none: a player is moved from the dates they had before the migration
	await context.sequelize.transaction(transaction => moveAffectionsToTheirSlot(context, transaction));
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	for (const name of Object.keys(AFFECTION_COLUMNS).reverse()) {
		await context.removeColumn("players", name);
	}
}
