import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { Guild } from "../../../../core/database/game/models/Guild";
import { GuildConstants } from "../../../../../../Lib/src/constants/GuildConstants";
import { GuildCreateConstants } from "../../../../../../Lib/src/constants/GuildCreateConstants";
import { checkNameString } from "../../../../../../Lib/src/utils/StringUtils";

export const commandInfo: ITestCommand = {
	name: "createguild",
	aliases: ["cguild"],
	commandFormat: "[name]",
	typeWaited: { name: TypeKey.STRING },
	minArgs: 0,
	description: "Crée gratuitement une guilde dont le joueur testeur devient le chef. Il ne doit pas déjà être dans une guilde. Nom sans espace, de 2 à 15 caractères (généré par défaut)"
};

/**
 * Create a guild led by the player, without its price nor the missions of a creation
 */
const createGuildTestCommand: ExecuteTestCommandLike = async (player, args) => {
	if (player.guildId && await Guild.findOne({ where: { id: player.guildId } })) {
		throw new Error("Vous êtes déjà dans une guilde !");
	}

	const name = args[0] ?? `Test${player.id}`;
	if (!checkNameString(name, GuildConstants.GUILD_NAME_LENGTH_RANGE)) {
		throw new Error(`Le nom de guilde ${name} n'est pas valide !`);
	}
	if (await Guild.findOne({ where: { name } })) {
		throw new Error(`Une guilde nommée ${name} existe déjà !`);
	}

	const guild = await Guild.create({
		name,
		chiefId: player.id,
		treasury: GuildCreateConstants.INITIAL_TREASURY
	});
	guild.updateLastDailyAt();
	player.guildId = guild.id;
	await Promise.all([guild.save(), player.save()]);

	return `Vous êtes maintenant le chef de la nouvelle guilde ${name} !`;
};

commandInfo.execute = createGuildTestCommand;
