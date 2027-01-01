import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import {
	Home, Homes
} from "../../../../core/database/game/models/Home";
import { CityDataController } from "../../../../data/City";
import { HomeLevel } from "../../../../../../Lib/src/types/HomeLevel";

const DEFAULT_CITY_ID = "ville_forte";

export const commandInfo: ITestCommand = {
	name: "createhome",
	aliases: ["givehome"],
	commandFormat: "[level] [cityId]",
	typeWaited: {
		level: TypeKey.INTEGER,
		cityId: TypeKey.STRING
	},
	minArgs: 0,
	description: "Donne une maison gratuite au joueur testeur, qui ne doit pas déjà en avoir une. Niveau de 1 à 8 (1 par défaut). Villes : boug_coton, claire_de_ville, coco_village, royal_castle, seawynne, ville_forte (par défaut)"
};

/**
 * Give a home to the player, without its price nor the missions of a purchase
 */
const createHomeTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const level = args[0] === undefined ? HomeLevel.getInitialLevel() : HomeLevel.getByLevel(parseInt(args[0], 10));
	if (!level) {
		throw new Error("Niveau de maison invalide, il doit être compris entre 1 et 8 !");
	}

	const cityId = args[1] ?? DEFAULT_CITY_ID;
	if (!CityDataController.instance.getById(cityId)) {
		throw new Error(`La ville ${cityId} n'existe pas !`);
	}

	if (await Homes.getOfPlayer(player.id)) {
		throw new Error("Vous avez déjà une maison ! Utilisez homeLevel pour changer son niveau, ou deletehome pour la supprimer.");
	}

	await Home.create({
		ownerId: player.id,
		cityId,
		level: level.level
	});

	return `Vous avez maintenant une maison de niveau ${level.level} dans la ville ${cityId} !`;
};

commandInfo.execute = createHomeTestCommand;
