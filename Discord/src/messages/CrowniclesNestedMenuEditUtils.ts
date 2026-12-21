import {
	ComponentType, InteractionEditReplyOptions, Message, MessageFlags
} from "discord.js";
import { CrowniclesInteraction } from "./CrowniclesInteraction";
import type { ContainerBuilder } from "@discordjs/builders";
import { DiscordConstants } from "../DiscordConstants";

function countComponents(container: ContainerBuilder): number {
	// Discord counts the container itself, the children of rows and sections, and each section accessory.
	let count = 1 + container.components.length;
	for (const component of container.components) {
		if ("components" in component) {
			count += component.components.length;
		}
		if ("accessory" in component && component.accessory) {
			count++;
		}
	}
	return count;
}

/** Keep every action and its description. Only decorative dividers are optional. */
export function fitMenuComponents(containers: ContainerBuilder[]): void {
	const total = containers.reduce((count, container) => count + countComponents(container), 0);
	const excess = total - DiscordConstants.MAX_MESSAGE_COMPONENTS;
	if (excess <= 0) {
		return;
	}
	const dividers = containers.flatMap(container => container.components
		.filter(component => component.data.type === ComponentType.Separator)
		.map(component => ({
			container, component
		})));
	if (excess > dividers.length) {
		throw new Error(`Menu exceeds Discord's component limit by ${excess - dividers.length} even without separators`);
	}
	for (const {
		container, component
	} of dividers.slice(0, excess)) {
		container.spliceComponents(container.components.indexOf(component), 1);
	}
}

export async function editNestedMenuMessage(
	message: Message,
	interaction: CrowniclesInteraction | undefined,
	options: Parameters<Message["edit"]>[0]
): Promise<void> {
	if (message.flags?.has(MessageFlags.Ephemeral) && interaction) {
		await interaction.editReply(options as InteractionEditReplyOptions);
		return;
	}
	await message.edit(options);
}
