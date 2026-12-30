import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { SkyEventType } from "../../../../../../Lib/src/constants/SkyConstants";
import { SkyEvent } from "./SkyEvent";

/**
 * A sky event a player observed. A player is rewarded once per event
 */
export class PlayerSkyObservation extends Model {
	declare readonly playerId: number;

	declare readonly skyEventId: number;

	declare readonly eventType: SkyEventType;

	/** Whether the observed asteroid is potentially hazardous */
	declare readonly hazardous: boolean;

	declare updatedAt: Date;

	declare createdAt: Date;
}

export class PlayerSkyObservations {
	static async hasObserved(playerId: number, skyEventId: number): Promise<boolean> {
		return await PlayerSkyObservation.findOne({
			where: {
				playerId, skyEventId
			}
		}) !== null;
	}

	/**
	 * Record an observation. Must be called under the lock of the player, after checking it was not already recorded
	 */
	static async record(playerId: number, event: SkyEvent): Promise<void> {
		await PlayerSkyObservation.create({
			playerId,
			skyEventId: event.id,
			eventType: event.type,
			hazardous: event.isHazardous()
		});
	}

	static getOfPlayer(playerId: number): Promise<PlayerSkyObservation[]> {
		return PlayerSkyObservation.findAll({ where: { playerId } });
	}
}

export function initModel(sequelize: Sequelize): void {
	PlayerSkyObservation.init({
		playerId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		skyEventId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		eventType: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false
		},
		hazardous: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: false
		},
		updatedAt: { type: DataTypes.DATE },
		createdAt: { type: DataTypes.DATE }
	}, {
		sequelize,
		tableName: "player_sky_observations",
		freezeTableName: true
	});
}

export default PlayerSkyObservation;
