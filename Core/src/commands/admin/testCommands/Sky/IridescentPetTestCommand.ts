import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import PetEntity, { PetEntities } from "../../../../core/database/game/models/PetEntity";

export const commandInfo: ITestCommand = {
	name: "iridescentpet",
	commandFormat: "",
	typeWaited: {},
	description: "Irise votre familier, ou lui retire ses couleurs s'il est déjà irisé"
};

const iridescentPetTestCommand: ExecuteTestCommandLike = async player => {
	const pet = await PetEntities.getById(player.petId);
	if (!pet) {
		throw new Error("Vous n'avez pas de familier !");
	}
	await PetEntity.withLocked(pet.id, async lockedPet => {
		lockedPet.iridescent = !lockedPet.iridescent;
		await lockedPet.save();
	});
	return pet.iridescent ? "Votre familier a perdu ses couleurs !" : "Votre familier est irisé !";
};

commandInfo.execute = iridescentPetTestCommand;
