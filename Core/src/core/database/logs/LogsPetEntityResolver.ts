import { PetEntity } from "../game/models/PetEntity";
import { LogsPetEntities } from "./models/LogsPetEntities";
import { dateToLogs } from "../../../../../Lib/src/utils/TimeUtils";

/**
 * Find or create a pet entity row in the logs database from its game representation.
 * @param petEntity
 */
export async function findOrCreateLogsPetEntity(petEntity: PetEntity): Promise<LogsPetEntities> {
	return (await LogsPetEntities.findOrCreate({
		where: {
			gameId: petEntity.id,
			creationTimestamp: dateToLogs(petEntity.creationDate)
		}
	}))[0];
}
