import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import i18n from "../../translations/i18n";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, EmbedField, User, SlashCommandBuilder
} from "discord.js";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { DiscordCache } from "../../bot/DiscordCache";
import { CrowniclesErrorEmbed } from "../../messages/CrowniclesErrorEmbed";
import { Language } from "../../../../Lib/src/Language";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import {
	CommandInventoryPacketReq,
	CommandInventoryPacketRes
} from "../../../../Lib/src/packets/commands/CommandInventoryPacket";
import { DiscordItemUtils } from "../../utils/DiscordItemUtils";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import { PacketUtils } from "../../utils/PacketUtils";
import { MessageFlags } from "discord-api-types/v10";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { resolveKeycloakDiscordUser } from "../../utils/KeycloakPlayerUtils";
import {
	DiscordCollectorUtils, disableRows
} from "../../utils/DiscordCollectorUtils";
import { CommandSkyObservePacketReq } from "../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import { ItemWithDetails } from "../../../../Lib/src/types/ItemWithDetails";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { DiscordConstants } from "../../DiscordConstants";
import { StringUtils } from "../../utils/StringUtils";

enum InventoryView {
	EQUIPPED = 0,
	BACKUP = 1,
	MATERIALS = 2,
	PLANTS = 3
}

async function getPacket(interaction: CrowniclesInteraction, keycloakUser: KeycloakUser): Promise<CommandInventoryPacketReq | null> {
	const askedPlayer = await PacketUtils.prepareAskedPlayer(interaction, keycloakUser);
	if (!askedPlayer) {
		return null;
	}

	return makePacket(CommandInventoryPacketReq, { askedPlayer });
}

function getBackupField<T = ItemWithDetails>(
	lng: Language,
	items: {
		display: T;
		slot: number;
	}[],
	slots: number,
	toFieldFunc: (displayPacket: T, language: Language) => EmbedField,
	itemKind: string
): EmbedField {
	const formattedTitle = i18n.t(`commands:inventory.${itemKind}`, {
		lng,
		count: items.length,
		max: slots - 1
	});
	if (slots <= 1) {
		return {
			name: formattedTitle,
			value: i18n.t("commands:inventory.noSlot", { lng }),
			inline: false
		};
	}
	let value = "";
	for (let i = 1; i < slots; ++i) {
		const search = items.find(item => item.slot === i);
		if (!search) {
			value += i18n.t("commands:inventory.emptySlot", { lng });
		}
		else {
			value += toFieldFunc(search.display, lng).value;
		}
		value += "\n";
	}
	return {
		name: formattedTitle,
		value,
		inline: false
	};
}

function getTalismanValue(packet: CommandInventoryPacketRes, lng: Language): string {
	const ownedTalismans = getOwnedTalismanLabels(packet, lng);
	return ownedTalismans.length > 0
		? ownedTalismans.join("\n")
		: i18n.t("commands:inventory.talismanNotOwned", { lng });
}

function getOwnedTalismanLabels(packet: CommandInventoryPacketRes, lng: Language): string[] {
	return [
		{
			isOwned: packet.hasTalisman,
			translationKey: "commands:inventory.talismans.anchorTalisman"
		},
		{
			isOwned: packet.hasCloneTalisman,
			translationKey: "commands:inventory.talismans.cloneTalisman"
		},
		{
			isOwned: packet.hasRemoteHarvestTalisman,
			translationKey: "commands:inventory.talismans.remoteHarvestTalisman"
		},
		{
			isOwned: packet.hasVeilTalisman,
			translationKey: "commands:inventory.talismans.veilTalisman"
		}
	]
		.filter(talisman => talisman.isOwned)
		.map(talisman => i18n.t(talisman.translationKey, { lng }))
		.concat((packet.specialItems ?? []).map(item => i18n.t(`commands:inventory.specialItems.${item}`, { lng })));
}

function getEquippedEmbed(packet: CommandInventoryPacketRes, pseudo: string, lng: Language, targetUser: User | null): CrowniclesEmbed {
	if (!packet.data) {
		throw new Error("Inventory packet data must not be undefined");
	}

	const embed = new CrowniclesEmbed()
		.addFields([
			DiscordItemUtils.getWeaponField(packet.data.weapon, lng),
			DiscordItemUtils.getArmorField(packet.data.armor, lng),
			DiscordItemUtils.getPotionField(packet.data.potion, lng),
			DiscordItemUtils.getObjectField(packet.data.object, lng),
			{
				name: i18n.t("commands:inventory.remedyPocket", { lng }),
				value: StringUtils.joinLines([
					packet.data.remedyPocket
						? DiscordItemUtils.getPotionField(packet.data.remedyPocket, lng).value
						: i18n.t("commands:inventory.emptyRemedyPocket", { lng }),
					packet.data.pendingDoses > 0 && i18n.t("commands:inventory.pendingDoses", {
						lng, amount: packet.data.pendingDoses
					})
				]),
				inline: false
			},
			{
				name: i18n.t("commands:inventory.talisman", { lng }),
				value: getTalismanValue(packet, lng),
				inline: false
			}
		]);
	return embed.formatAuthorOrTitle(i18n.t("commands:inventory.title", {
		lng,
		pseudo
	}), targetUser);
}

function getBackupEmbed(packet: CommandInventoryPacketRes, pseudo: string, lng: Language, targetUser: User | null): CrowniclesEmbed {
	if (packet.data) {
		const embed = new CrowniclesEmbed()
			.addFields([
				getBackupField(lng, packet.data.backupWeapons, packet.data.slots.weapons, DiscordItemUtils.getWeaponField, "weapons"),
				getBackupField(lng, packet.data.backupArmors, packet.data.slots.armors, DiscordItemUtils.getArmorField, "armors"),
				getBackupField(lng, packet.data.backupPotions, packet.data.slots.potions, DiscordItemUtils.getPotionField, "potions"),
				getBackupField(lng, packet.data.backupObjects, packet.data.slots.objects, DiscordItemUtils.getObjectField, "objects")
			]);
		return embed.formatAuthorOrTitle(i18n.t("commands:inventory.stockTitle", {
			lng,
			pseudo
		}), targetUser);
	}

	throw new Error("Inventory packet data must not be undefined");
}

/**
 * Splits an array into chunks of specified size
 */
function splitIntoColumns<T>(array: T[], columnCount: number): T[][] {
	const itemsPerColumn = Math.ceil(array.length / columnCount);
	const columns: T[][] = [];

	for (let i = 0; i < columnCount; i++) {
		const start = i * itemsPerColumn;
		if (start < array.length) {
			columns.push(array.slice(start, start + itemsPerColumn));
		}
	}

	return columns;
}

interface BuildColumnFieldParams {
	column: string[];
	isFirstColumn: boolean;
	materialsCount: number;
	lng: Language;
}

/**
 * Builds a field from a column of material lines, respecting the character limit
 */
function buildColumnField(params: BuildColumnFieldParams): EmbedField[] {
	const {
		column, isFirstColumn, materialsCount, lng
	} = params;
	const fields: EmbedField[] = [];
	let currentFieldValue = "";

	const getFieldName = (fieldsLength: number): string => isFirstColumn && fieldsLength === 0
		? i18n.t("commands:inventory.materialsField", {
			lng, count: materialsCount
		})
		: DiscordConstants.EMBED.EMPTY_FIELD_NAME;

	for (const line of column) {
		const potentialValue = currentFieldValue ? `${currentFieldValue}\n${line}` : line;

		if (potentialValue.length > DiscordConstants.EMBED.FIELD_VALUE_MAX_LENGTH && currentFieldValue) {
			fields.push({
				name: getFieldName(fields.length),
				value: currentFieldValue,
				inline: true
			});
			currentFieldValue = line;
		}
		else {
			currentFieldValue = potentialValue;
		}
	}

	if (currentFieldValue) {
		fields.push({
			name: getFieldName(fields.length),
			value: currentFieldValue,
			inline: true
		});
	}

	return fields;
}

function getMaterialsEmbed(packet: CommandInventoryPacketRes, pseudo: string, lng: Language, targetUser: User | null): CrowniclesEmbed {
	if (!packet.data) {
		throw new Error("Inventory packet data must not be undefined");
	}

	const materials = packet.data.materials;
	const embed = new CrowniclesEmbed().formatAuthorOrTitle(i18n.t("commands:inventory.materialsTitle", {
		lng,
		pseudo
	}), targetUser);

	if (materials.length === 0) {
		embed.addFields([
			{
				name: i18n.t("commands:inventory.materialsField", {
					lng, count: 0
				}),
				value: i18n.t("commands:inventory.noMaterials", { lng }),
				inline: false
			}
		]);
		return embed;
	}

	// Sort materials alphabetically by name
	const sortedMaterials = [...materials].sort((a, b) => {
		const nameA = i18n.t(`models:materials.${a.materialId}`, { lng });
		const nameB = i18n.t(`models:materials.${b.materialId}`, { lng });
		return nameA.localeCompare(nameB, lng);
	});
	const materialLines = sortedMaterials.map(m => {
		const emoji = CrowniclesIcons.materials[m.materialId] ?? CrowniclesIcons.inventory.stock;
		const name = i18n.t(`models:materials.${m.materialId}`, { lng });
		return `${emoji} **${name}** x${m.quantity}`;
	});

	// Split into columns and build fields
	const columns = splitIntoColumns(materialLines, 3);
	const fields: EmbedField[] = [];

	for (let i = 0; i < columns.length; i++) {
		fields.push(...buildColumnField({
			column: columns[i],
			isFirstColumn: i === 0,
			materialsCount: materials.length,
			lng
		}));
	}

	embed.addFields(fields);
	return embed;
}

type InventoryPlants = NonNullable<NonNullable<CommandInventoryPacketRes["data"]>["plants"]>;

function buildSeedField(plants: InventoryPlants, lng: Language): EmbedField {
	return {
		name: i18n.t("commands:inventory.seedSlot", { lng }),
		value: plants.seed ? DisplayUtils.getPlantDisplay(plants.seed, lng) : i18n.t("commands:inventory.emptySlot", { lng }),
		inline: false
	};
}

function buildPlantSlotsField(plants: InventoryPlants, lng: Language): EmbedField {
	const plantEntries = Array.from({ length: plants.maxPlantSlots }, (_unused, slot) => {
		const found = plants.plantSlots.find(p => p.slot === slot);
		return found ? DisplayUtils.getPlantDisplay(found.plantId, lng) : i18n.t("commands:inventory.emptySlot", { lng });
	});
	return {
		name: i18n.t("commands:inventory.plantSlots", {
			lng,
			count: plants.plantSlots.length,
			max: plants.maxPlantSlots
		}),
		value: plantEntries.join("\n"),
		inline: false
	};
}

function buildHomeStorageLinkField(lng: Language): EmbedField {
	return {
		name: i18n.t("commands:inventory.plantsLinkedToHomeStorageTitle", { lng }),
		value: i18n.t("commands:inventory.plantsLinkedToHomeStorage", { lng }),
		inline: false
	};
}

function getPlantsEmbed(packet: CommandInventoryPacketRes, pseudo: string, lng: Language, targetUser: User | null): CrowniclesEmbed {
	if (!packet.data) {
		throw new Error("Inventory packet data must not be undefined");
	}

	const embed = new CrowniclesEmbed().formatAuthorOrTitle(i18n.t("commands:inventory.plantsTitle", {
		lng,
		pseudo
	}), targetUser);

	const plants = packet.data.plants;
	if (!plants) {
		embed.addFields([
			{
				name: i18n.t("commands:inventory.plantsField", {
					lng, count: 0
				}),
				value: i18n.t("commands:inventory.noPlants", { lng }),
				inline: false
			}
		]);
		return embed;
	}

	embed.addFields([
		buildSeedField(plants, lng),
		buildPlantSlotsField(plants, lng),
		...plants.linkedToHomeStorage ? [buildHomeStorageLinkField(lng)] : []
	]);
	return embed;
}

const OBSERVE_SKY_CUSTOM_ID = "observeSky";

function buildObserveSkyButton(lng: Language): ButtonBuilder {
	return new ButtonBuilder()
		.setCustomId(OBSERVE_SKY_CUSTOM_ID)
		.setEmoji(CrowniclesIcons.other.telescope)
		.setLabel(i18n.t("commands:inventory.observeSky", { lng }))
		.setStyle(ButtonStyle.Primary);
}

/**
 * Ask Core what the telescope shows, the answer being displayed in the reply to the click
 */
async function observeSky(buttonInteraction: ButtonInteraction, context: PacketContext): Promise<void> {
	const discord = context.discord;
	if (!discord) {
		return;
	}
	await DiscordCollectorUtils.deferReply(buttonInteraction);
	PacketUtils.sendPacketToBackend({
		...context,
		discord: {
			...discord,
			...DiscordCollectorUtils.cacheRespondingComponent(buttonInteraction, discord.language)
		}
	}, makePacket(CommandSkyObservePacketReq, {}));
}

export async function handleCommandInventoryPacketRes(packet: CommandInventoryPacketRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);

	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	if (!packet.foundPlayer) {
		await interaction.reply({
			embeds: [
				new CrowniclesErrorEmbed(
					interaction.user,
					context,
					interaction,
					i18n.t("error:playerDoesntExist", { lng })
				)
			],
			flags: MessageFlags.Ephemeral
		});
		return;
	}
	const username = await DisplayUtils.getEscapedUsername(packet.keycloakId!, lng);
	const targetUser = await resolveKeycloakDiscordUser(packet.keycloakId!);
	let currentView = InventoryView.EQUIPPED;

	const embeds = [
		getEquippedEmbed(packet, username, lng, targetUser),
		getBackupEmbed(packet, username, lng, targetUser),
		getMaterialsEmbed(packet, username, lng, targetUser),
		getPlantsEmbed(packet, username, lng, targetUser)
	];

	/**
	 * All views with their button labels and custom IDs, in fixed display order
	 */
	const viewButtons = [
		{
			view: InventoryView.EQUIPPED,
			customId: "viewEquipped",
			label: i18n.t("commands:inventory.seeEquippedItems", { lng })
		},
		{
			view: InventoryView.BACKUP,
			customId: "viewBackup",
			label: i18n.t("commands:inventory.seeBackupItems", { lng })
		},
		{
			view: InventoryView.MATERIALS,
			customId: "viewMaterials",
			label: i18n.t("commands:inventory.seeMaterials", { lng })
		},
		{
			view: InventoryView.PLANTS,
			customId: "viewPlants",
			label: i18n.t("commands:inventory.seePlants", { lng })
		}
	];

	// The telescope is used from the inventory of its owner only
	const canObserveSky = packet.keycloakId === context.keycloakId && (packet.specialItems ?? []).includes(SPECIAL_ITEMS.TELESCOPE);
	const allCustomIds = [...viewButtons.map(v => v.customId), ...canObserveSky ? [OBSERVE_SKY_CUSTOM_ID] : []];

	function createButtons(view: InventoryView): ActionRowBuilder<ButtonBuilder> {
		const buttons = viewButtons
			.filter(v => v.view !== view)
			.map(v => new ButtonBuilder()
				.setCustomId(v.customId)
				.setLabel(v.label)
				.setStyle(ButtonStyle.Secondary));
		if (canObserveSky) {
			buttons.push(buildObserveSkyButton(lng));
		}
		return new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
	}

	const msg = await interaction.replyWithMessage({
		embeds: [embeds[currentView]],
		components: [createButtons(currentView)]
	});
	if (!msg) {
		return;
	}
	const collector = msg.createMessageComponentCollector({
		filter: buttonInteraction => allCustomIds.includes(buttonInteraction.customId),
		time: Constants.MESSAGES.COLLECTOR_TIME
	});
	collector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}

		if (buttonInteraction.customId === OBSERVE_SKY_CUSTOM_ID) {
			await observeSky(buttonInteraction, context);
			return;
		}

		const targetView = viewButtons.find(v => v.customId === buttonInteraction.customId);
		if (targetView) {
			currentView = targetView.view;
		}

		await buttonInteraction.update({
			embeds: [embeds[currentView]],
			components: [createButtons(currentView)]
		});
	});
	collector.on("end", async () => {
		const row = createButtons(currentView);
		disableRows([row]);

		await msg.edit({ components: [row] });
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("inventory")
		.addUserOption(option =>
			SlashCommandBuilderGenerator.generateOption("inventory", "user", option)
				.setRequired(false))
		.addIntegerOption(option =>
			SlashCommandBuilderGenerator.generateOption("inventory", "rank", option)
				.setRequired(false)) as SlashCommandBuilder,
	getPacket,
	mainGuildCommand: false
};
