import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import { SkyRefresh } from "../../../../core/sky/SkyRefresh";

export const commandInfo: ITestCommand = {
	name: "skyrefresh",
	commandFormat: "",
	typeWaited: {},
	description: "Remplit le calendrier du ciel depuis les services externes, comme la tâche de fond"
};

const skyRefreshTestCommand: ExecuteTestCommandLike = async () => {
	SkyRefresh.reset();
	await SkyRefresh.run();
	return "Calendrier du ciel rafraîchi !";
};

commandInfo.execute = skyRefreshTestCommand;
