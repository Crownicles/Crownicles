import {
	ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder,
	parseEmoji, SeparatorBuilder, SeparatorSpacingSize,
	TextDisplayBuilder
} from "discord.js";
import {
	ComponentInteraction,
	HomeFeatureHandler, HomeFeatureHandlerContext, HomeFeatureMenuOption
} from "../HomeMenuTypes";
import { CrowniclesNestedMenus } from "../../../../../messages/CrowniclesNestedMenus";
import { createHomeFeatureCollector } from "../HomeCollectorUtils";
import i18n from "../../../../../translations/i18n";
import { StringUtils } from "../../../../../utils/StringUtils";
import { DisplayUtils } from "../../../../../utils/DisplayUtils";
import { CrowniclesIcons } from "../../../../../../../Lib/src/CrowniclesIcons";
import { ItemCategory } from "../../../../../../../Lib/src/constants/ItemConstants";
import { Language } from "../../../../../../../Lib/src/Language";
import { HomeMenuIds } from "../HomeMenuConstants";
import { getSlotCountForCategory } from "../../../../../../../Lib/src/types/HomeFeatures";
import { ItemWithDetails } from "../../../../../../../Lib/src/types/ItemWithDetails";
import {
	addButtonToRow, DiscordCollectorUtils
} from "../../../../../utils/DiscordCollectorUtils";
import { DiscordConstants } from "../../../../../DiscordConstants";
import { DiscordMQTT } from "../../../../../bot/DiscordMQTT";
import { makePacket } from "../../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportHomeChestActionReq,
	CommandReportHomeChestActionRes,
	ChestAction
} from "../../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { HomeConstants } from "../../../../../../../Lib/src/constants/HomeConstants";
import { CATEGORY_INFO } from "../../../../../utils/ItemCategoryInfo";
import { ChestPlantHandler } from "./ChestPlantHandler";
import { ReactionCollectorCreationPacket } from "../../../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorHomeChestCloseReaction } from "../../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";

type ItemSlotDisplay = {
	slot: number;
	details: ItemWithDetails;
};

type ChestItemLists = {
	chestItems: ItemSlotDisplay[];
	depositableItems: ItemSlotDisplay[];
};

type ChestCapacityFlags = {
	hasEmptySlots: boolean;
	regularSlotsFull: boolean;
	onlyRemedyPocketFree: boolean;
};

type ChestSection = {
	items: ItemSlotDisplay[];
	category: ItemCategory;
	rows: ActionRowBuilder<ButtonBuilder>[];
	emoteIndex: number;
	customIdPrefix: string;
	isDisabled: (item: ItemSlotDisplay) => boolean;
};

/**
 * With the chest and the inventory both full, an item can only be exchanged for another one
 */
function isSwapNeeded(items: ChestItemLists, capacity: ChestCapacityFlags): boolean {
	const bothFull = !capacity.hasEmptySlots && capacity.regularSlotsFull;
	return bothFull && items.chestItems.length > 0 && items.depositableItems.length > 0;
}

function canWithdraw(item: ItemSlotDisplay, capacity: ChestCapacityFlags): boolean {
	return !capacity.regularSlotsFull || (capacity.onlyRemedyPocketFree && "remedy" in item.details && item.details.remedy !== undefined);
}

export class ChestFeatureHandler implements HomeFeatureHandler {
	public readonly featureId = HomeMenuIds.FEATURE_CHEST;

	private readonly plantHandler = new ChestPlantHandler({
		buildItemButton: this.buildItemButton.bind(this),
		buildV2Container: this.buildV2Container.bind(this),
		createChestCollector: this.createChestCollector.bind(this),
		refreshChestCategoriesMenu: this.refreshChestCategoriesMenu.bind(this)
	});

	/** City visits whose inventory changed through the chest: every service lists stale equipment until the city is rebuilt */
	private readonly citiesWithMovedEquipment = new WeakSet<ReactionCollectorCreationPacket>();

	private hasAnyChestSlots(ctx: HomeFeatureHandlerContext): boolean {
		const slots = ctx.homeData.features.chestSlots;
		return slots.weapon + slots.armor + slots.potion + slots.object > 0;
	}

	public isAvailable(ctx: HomeFeatureHandlerContext): boolean {
		return this.hasAnyChestSlots(ctx);
	}

	public getMenuOption(ctx: HomeFeatureHandlerContext): HomeFeatureMenuOption | null {
		if (!this.isAvailable(ctx)) {
			return null;
		}

		return {
			label: i18n.t("commands:report.city.homes.chest.menuLabel", { lng: ctx.lng }),
			description: i18n.t("commands:report.city.homes.chest.menuDescription", { lng: ctx.lng }),
			emoji: CrowniclesIcons.city.homeUpgrades.chest,
			value: HomeMenuIds.CHEST_MENU,
			buttonLabel: i18n.t("commands:report.city.homes.chest.buttonLabel", { lng: ctx.lng })
		};
	}

	public async handleFeatureSelection(
		_ctx: HomeFeatureHandlerContext,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		await DiscordCollectorUtils.deferUpdate(componentInteraction);
		await nestedMenus.changeMenu(HomeMenuIds.CHEST_MENU);
	}

	public async handleSubMenuSelection(
		ctx: HomeFeatureHandlerContext,
		selectedValue: string,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<boolean> {
		if (selectedValue === HomeMenuIds.BACK_TO_HOME && this.citiesWithMovedEquipment.has(ctx.packet)) {
			await DiscordCollectorUtils.deferUpdate(componentInteraction);
			await this.closeChest(ctx, componentInteraction, nestedMenus);
			return true;
		}

		// Exact match navigation
		const navigationTargets: Record<string, string> = {
			[HomeMenuIds.BACK_TO_HOME]: HomeMenuIds.HOME_MENU,
			[HomeMenuIds.CHEST_BACK_TO_CATEGORIES]: HomeMenuIds.CHEST_MENU
		};

		if (navigationTargets[selectedValue]) {
			await DiscordCollectorUtils.deferUpdate(componentInteraction);
			await nestedMenus.changeMenu(navigationTargets[selectedValue]);
			return true;
		}

		// Prefix-based action routing
		return this.handlePrefixAction(ctx, selectedValue, componentInteraction, nestedMenus);
	}

	/**
	 * Leave the chest after moving equipment: Core sends the city again, rebuilt from the current inventory
	 */
	private async closeChest(
		ctx: HomeFeatureHandlerContext,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		const reactionIndex = ctx.packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorHomeChestCloseReaction.name);
		if (reactionIndex === -1) {
			await nestedMenus.changeMenu(HomeMenuIds.HOME_MENU);
			return;
		}
		DiscordCollectorUtils.sendReaction(ctx.packet, ctx.context, ctx.context.keycloakId!, componentInteraction, reactionIndex);
	}

	private async handlePrefixAction(
		ctx: HomeFeatureHandlerContext,
		selectedValue: string,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<boolean> {
		const actionRoutes: {
			prefix: string; action: ChestAction;
		}[] = [
			{
				prefix: HomeMenuIds.CHEST_DEPOSIT_PREFIX, action: HomeConstants.CHEST_ACTIONS.DEPOSIT
			},
			{
				prefix: HomeMenuIds.CHEST_WITHDRAW_PREFIX, action: HomeConstants.CHEST_ACTIONS.WITHDRAW
			},
			{
				prefix: HomeMenuIds.CHEST_SWAP_TARGET_PREFIX, action: HomeConstants.CHEST_ACTIONS.SWAP
			}
		];

		const matchedRoute = actionRoutes.find(route => selectedValue.startsWith(route.prefix));
		if (matchedRoute) {
			await this.handleChestActionByPrefix({
				ctx,
				selectedValue,
				componentInteraction,
				nestedMenus,
				prefix: matchedRoute.prefix,
				action: matchedRoute.action
			});
			return true;
		}

		// Plant-related actions (deposit, withdraw, pagination, tab navigation)
		if (await this.plantHandler.handlePlantInteraction(ctx, selectedValue, componentInteraction, nestedMenus)) {
			return true;
		}

		const categoryIndex = this.parsePrefixIndex(selectedValue, HomeMenuIds.CHEST_CATEGORY_PREFIX);
		if (categoryIndex !== null) {
			await this.showCategoryDetail(ctx, categoryIndex, componentInteraction, nestedMenus);
			return true;
		}

		if (selectedValue.startsWith(HomeMenuIds.CHEST_SWAP_SELECT_PREFIX)) {
			await this.handleSwapSelect(ctx, selectedValue, componentInteraction, nestedMenus);
			return true;
		}

		if (selectedValue.startsWith(HomeMenuIds.CHEST_BACK_TO_DETAIL_PREFIX)) {
			await DiscordCollectorUtils.deferUpdate(componentInteraction);
			const categoryIndex = parseInt(selectedValue.replace(HomeMenuIds.CHEST_BACK_TO_DETAIL_PREFIX, ""), 10);
			await nestedMenus.changeMenu(`${HomeMenuIds.CHEST_CATEGORY_DETAIL_PREFIX}${categoryIndex}`);
			return true;
		}

		return false;
	}

	/**
	 * Parse a numeric index from a prefixed value. Returns null if not matching or invalid.
	 */
	private parsePrefixIndex(value: string, prefix: string): number | null {
		if (!value.startsWith(prefix)) {
			return null;
		}
		const index = parseInt(value.replace(prefix, ""), 10);
		return Number.isNaN(index) ? null : index;
	}

	/**
	 * Display an item with its stats, without the stat caps irrelevant to storage.
	 */
	private formatChestItem(details: ItemWithDetails, category: ItemCategory, lng: Language): string {
		return DisplayUtils.getItemDisplayWithStats(DisplayUtils.withUnlimitedMaxValue(details, category), lng);
	}

	/**
	 * Build a button for an item action (deposit/withdraw/swap).
	 */
	private buildItemButton(params: {
		emoteIndex: number; customId: string; disabled?: boolean;
	}): ButtonBuilder {
		const button = new ButtonBuilder()
			.setCustomId(params.customId)
			.setStyle(ButtonStyle.Secondary)
			.setDisabled(params.disabled ?? false);
		const emoji = CrowniclesIcons.choiceEmotes[params.emoteIndex];
		return emoji ? button.setEmoji(emoji) : button.setLabel(String(params.emoteIndex + 1));
	}

	/**
	 * Add a section of items with buttons.
	 * Returns one line per displayed item and the updated emote index.
	 */
	private addItemSectionWithButtons(params: {
		items: ItemSlotDisplay[];
		category: ItemCategory;
		rows: ActionRowBuilder<ButtonBuilder>[];
		emoteIndex: number;
		customIdPrefix: string;
		isDisabled?: (item: ItemSlotDisplay) => boolean;
		lng: Language;
	}): {
		lines: string[]; emoteIndex: number;
	} {
		const lines: string[] = [];
		let { emoteIndex } = params;

		for (const item of params.items) {
			const button = this.buildItemButton({
				emoteIndex,
				customId: `${params.customIdPrefix}${item.slot}`,
				disabled: params.isDisabled?.(item) ?? false
			});
			const itemDisplay = this.formatChestItem(item.details, params.category, params.lng);
			lines.push(`${CrowniclesIcons.choiceEmotes[emoteIndex] ?? String(emoteIndex + 1)} - ${itemDisplay}`);
			addButtonToRow(params.rows, button);
			emoteIndex++;
		}

		return {
			lines, emoteIndex
		};
	}

	/**
	 * Parse action params from a customId string like "PREFIX_{category}_{slot}" or "PREFIX_{category}_{slot}_{chestSlot}"
	 */
	private parseChestActionParams(selectedValue: string, prefix: string): {
		category: ItemCategory; slot: number; chestSlot?: number;
	} {
		const parts = selectedValue.replace(prefix, "").split("_");
		return {
			category: parseInt(parts[0], 10) as ItemCategory,
			slot: parseInt(parts[1], 10),
			chestSlot: parts[2] !== undefined ? parseInt(parts[2], 10) : undefined
		};
	}

	private async showCategoryDetail(
		ctx: HomeFeatureHandlerContext,
		categoryIndex: number,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		const catInfo = CATEGORY_INFO[categoryIndex];
		if (!catInfo) {
			await DiscordCollectorUtils.deferUpdate(componentInteraction);
			return;
		}

		if (!ctx.homeData.chest) {
			await DiscordCollectorUtils.deferUpdate(componentInteraction);
			return;
		}

		await DiscordCollectorUtils.deferUpdate(componentInteraction);
		this.registerCategoryMenu(ctx, categoryIndex, nestedMenus);
		await nestedMenus.changeMenu(`${HomeMenuIds.CHEST_CATEGORY_DETAIL_PREFIX}${categoryIndex}`);
	}

	/**
	 * Rebuild the category detail menu in-place after a chest action.
	 * Called from the AsyncPacketSender callback.
	 */
	private async rebuildCategoryDetailMenu(
		ctx: HomeFeatureHandlerContext,
		categoryIndex: number,
		nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		this.registerCategoryMenu(ctx, categoryIndex, nestedMenus);
		await nestedMenus.changeMenu(`${HomeMenuIds.CHEST_CATEGORY_DETAIL_PREFIX}${categoryIndex}`);
	}

	/**
	 * Build a V2 container from title, description text, and button rows.
	 */
	private buildV2Container(title: string, description: string, rows: ActionRowBuilder<ButtonBuilder>[]): ContainerBuilder {
		const container = new ContainerBuilder();
		container.addTextDisplayComponents(new TextDisplayBuilder().setContent(StringUtils.formatHeader(title)));
		container.addTextDisplayComponents(new TextDisplayBuilder().setContent(description));
		container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
		for (const row of rows) {
			container.addActionRowComponents(row);
		}
		return container;
	}

	/**
	 * Re-register the chest categories menu (HOME_CHEST_MENU) with updated item counts.
	 * Called after a deposit/withdraw to keep category buttons in sync.
	 */
	private refreshChestCategoriesMenu(
		ctx: HomeFeatureHandlerContext,
		nestedMenus: CrowniclesNestedMenus
	): void {
		const container = new ContainerBuilder();
		container.addTextDisplayComponents(
			new TextDisplayBuilder().setContent(StringUtils.formatHeader(this.getSubMenuTitle(ctx, ctx.pseudo)))
		);
		container.addTextDisplayComponents(
			new TextDisplayBuilder().setContent(this.getSubMenuDescription(ctx))
		);
		this.addChestCategoryButtons(ctx, container);

		nestedMenus.registerMenu(HomeMenuIds.CHEST_MENU, {
			containers: [container],
			createCollector: this.createChestCollector(ctx)
		});
	}

	/**
	 * Create a collector that delegates button interactions to handleSubMenuSelection.
	 */
	private createChestCollector(ctx: HomeFeatureHandlerContext): ReturnType<typeof createHomeFeatureCollector> {
		return createHomeFeatureCollector(this, ctx);
	}

	/**
	 * Build and register the category detail menu with its embed, buttons and collector.
	 */
	private registerCategoryMenu(
		ctx: HomeFeatureHandlerContext,
		categoryIndex: number,
		nestedMenus: CrowniclesNestedMenus
	): void {
		const catInfo = CATEGORY_INFO[categoryIndex];
		const chest = ctx.homeData.chest!;

		const categoryChestItems = chest.chestItems.filter(item => item.category === catInfo.category);
		const categoryDepositableItems = chest.depositableItems.filter(item => item.category === catInfo.category);
		const maxSlots = getSlotCountForCategory(chest.slotsPerCategory, catInfo.category);
		const hasEmptySlots = categoryChestItems.length < maxSlots;

		const menuId = `${HomeMenuIds.CHEST_CATEGORY_DETAIL_PREFIX}${categoryIndex}`;

		// Build description header and inventory info
		const description = this.buildCategoryMenuContent(ctx, catInfo, {
			chestItems: categoryChestItems,
			depositableItems: categoryDepositableItems,
			maxSlots,
			hasEmptySlots
		});

		nestedMenus.registerMenu(menuId, {
			containers: [
				this.buildV2Container(
					i18n.t("commands:report.city.homes.chest.title", {
						lng: ctx.lng, pseudo: ctx.pseudo
					}),
					description.text,
					description.rows
				)
			],
			createCollector: this.createChestCollector(ctx)
		});
	}

	/**
	 * Build the full content (description + buttons) for a category menu.
	 */
	private buildCategoryMenuContent(
		ctx: HomeFeatureHandlerContext,
		catInfo: typeof CATEGORY_INFO[number],
		categoryData: {
			chestItems: ItemSlotDisplay[];
			depositableItems: ItemSlotDisplay[];
			maxSlots: number;
			hasEmptySlots: boolean;
		}
	): {
		text: string; rows: ActionRowBuilder<ButtonBuilder>[];
	} {
		const {
			chestItems: categoryChestItems,
			depositableItems: categoryDepositableItems,
			maxSlots,
			hasEmptySlots
		} = categoryData;
		const chest = ctx.homeData.chest!;
		const rows: ActionRowBuilder<ButtonBuilder>[] = [new ActionRowBuilder<ButtonBuilder>()];

		// Build header
		const header = i18n.t("commands:report.city.homes.chest.categoryHeader", {
			lng: ctx.lng,
			category: i18n.t(`items:categories.${catInfo.translationKey}`, { lng: ctx.lng }),
			count: categoryChestItems.length,
			total: maxSlots
		});

		// Inventory capacity info
		const activeItem = categoryDepositableItems.find(item => item.slot === 0);
		const backupCount = categoryDepositableItems.filter(item => item.slot > 0).length;
		const maxBackup = Math.max(getSlotCountForCategory(chest.inventoryCapacity, catInfo.category) - 1, 0);
		const regularSlotsFull = activeItem !== undefined && backupCount >= maxBackup;
		const capacity = {
			hasEmptySlots,
			regularSlotsFull,
			onlyRemedyPocketFree: regularSlotsFull && catInfo.category === ItemCategory.POTION && chest.inventoryCapacity.remedyPocketFree
		};

		const inventoryInfo = i18n.t("commands:report.city.homes.chest.inventoryInfo", {
			lng: ctx.lng,
			equipped: activeItem ? CrowniclesIcons.collectors.accept : CrowniclesIcons.collectors.refuse,
			backupCount,
			maxBackup
		});

		const text = StringUtils.joinParagraphs([
			StringUtils.joinLines([header, inventoryInfo]),
			this.buildWarningBanners(ctx.lng, capacity, categoryChestItems),
			...this.buildCategorySections(
				ctx,
				catInfo,
				{
					chestItems: categoryChestItems,
					depositableItems: categoryDepositableItems
				},
				capacity,
				rows
			)
		]);

		// Back button
		addButtonToRow(rows, new ButtonBuilder()
			.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!)
			.setCustomId(HomeMenuIds.CHEST_BACK_TO_CATEGORIES)
			.setStyle(ButtonStyle.Secondary));

		return {
			text, rows
		};
	}

	/**
	 * Build warning banners for chest/inventory full states.
	 */
	private buildWarningBanners(lng: Language, capacity: ChestCapacityFlags, chestItems: ItemSlotDisplay[]): string {
		const noWithdrawal = capacity.regularSlotsFull && !chestItems.some(item => canWithdraw(item, capacity));
		return StringUtils.joinLines([
			!capacity.hasEmptySlots && i18n.t("commands:report.city.homes.chest.chestFull", { lng }),
			noWithdrawal && i18n.t("commands:report.city.homes.chest.inventoryFullLabel", { lng })
		]);
	}

	/**
	 * Build deposit/withdraw/swap sections with buttons, one paragraph per section.
	 */
	private buildCategorySections(
		ctx: HomeFeatureHandlerContext,
		catInfo: typeof CATEGORY_INFO[number],
		items: ChestItemLists,
		capacity: ChestCapacityFlags,
		rows: ActionRowBuilder<ButtonBuilder>[]
	): string[] {
		if (items.chestItems.length === 0 && items.depositableItems.length === 0) {
			return [i18n.t("commands:report.city.homes.chest.noStoredItems", { lng: ctx.lng })];
		}

		const swap = isSwapNeeded(items, capacity);
		const deposit = this.buildDepositSection(ctx, {
			items: items.depositableItems,
			category: catInfo.category,
			rows,
			emoteIndex: 0,
			customIdPrefix: `${swap ? HomeMenuIds.CHEST_SWAP_SELECT_PREFIX : HomeMenuIds.CHEST_DEPOSIT_PREFIX}${catInfo.category}_`,
			isDisabled: () => !swap && !capacity.hasEmptySlots
		}, swap);

		// A full reserve still allows a direct withdrawal into a free remedy pocket, alongside swaps.
		if (swap && !items.chestItems.some(item => canWithdraw(item, capacity))) {
			return [...deposit.sections, this.buildChestContentSection(ctx, catInfo, items.chestItems)];
		}
		return [
			...deposit.sections,
			...this.buildWithdrawSection(ctx, {
				items: items.chestItems,
				category: catInfo.category,
				rows,
				emoteIndex: deposit.emoteIndex,
				customIdPrefix: `${HomeMenuIds.CHEST_WITHDRAW_PREFIX}${catInfo.category}_`,
				isDisabled: item => !canWithdraw(item, capacity)
			})
		];
	}

	/**
	 * Build the items the player can put in the chest, or swap with a stored one when both sides are full.
	 */
	private buildDepositSection(ctx: HomeFeatureHandlerContext, section: ChestSection, swap: boolean): {
		sections: string[];
		emoteIndex: number;
	} {
		if (section.items.length === 0) {
			return {
				sections: [], emoteIndex: section.emoteIndex
			};
		}
		const {
			lines, emoteIndex
		} = this.addItemSectionWithButtons({
			...section, lng: ctx.lng
		});
		const title = i18n.t(swap ? "commands:report.city.homes.chest.swapSection" : "commands:report.city.homes.chest.depositSection", { lng: ctx.lng });
		return {
			sections: [StringUtils.joinLines([title, ...lines])], emoteIndex
		};
	}

	/**
	 * Build the stored items the player can take back.
	 */
	private buildWithdrawSection(ctx: HomeFeatureHandlerContext, section: ChestSection): string[] {
		if (section.items.length === 0) {
			return [];
		}
		const { lines } = this.addItemSectionWithButtons({
			...section, lng: ctx.lng
		});
		return [StringUtils.joinLines([i18n.t("commands:report.city.homes.chest.withdrawSection", { lng: ctx.lng }), ...lines])];
	}

	/**
	 * Build a read-only list of the items stored in the chest for a category.
	 */
	private buildChestContentSection(
		ctx: HomeFeatureHandlerContext,
		catInfo: typeof CATEGORY_INFO[number],
		chestItems: ItemSlotDisplay[]
	): string {
		return StringUtils.joinLines([
			i18n.t("commands:report.city.homes.chest.chestContentSection", { lng: ctx.lng }),
			...chestItems.map(item => i18n.t("commands:report.city.homes.chest.chestContentLine", {
				lng: ctx.lng,
				item: this.formatChestItem(item.details, catInfo.category, ctx.lng)
			}))
		]);
	}

	private async handleChestActionByPrefix({
		ctx, selectedValue, componentInteraction, nestedMenus, prefix, action
	}: {
		ctx: HomeFeatureHandlerContext;
		selectedValue: string;
		componentInteraction: ComponentInteraction;
		nestedMenus: CrowniclesNestedMenus;
		prefix: string;
		action: ChestAction;
	}): Promise<void> {
		const params = this.parseChestActionParams(selectedValue, prefix);
		await DiscordCollectorUtils.deferUpdate(componentInteraction);
		await this.sendChestAction({
			ctx,
			action,
			slot: params.slot,
			category: params.category,
			nestedMenus,
			chestSlot: params.chestSlot
		});
	}

	/**
	 * Handle step 1 of swap: player selected an inventory item to swap.
	 * Open a sub-menu showing chest items as targets.
	 */
	private async handleSwapSelect(
		ctx: HomeFeatureHandlerContext,
		selectedValue: string,
		componentInteraction: ComponentInteraction,
		nestedMenus: CrowniclesNestedMenus
	): Promise<void> {
		const {
			category, slot: inventorySlot
		} = this.parseChestActionParams(selectedValue, HomeMenuIds.CHEST_SWAP_SELECT_PREFIX);
		await DiscordCollectorUtils.deferUpdate(componentInteraction);

		const categoryIndex = CATEGORY_INFO.findIndex(c => c.category === category);
		if (categoryIndex === -1) {
			return;
		}

		this.registerSwapTargetMenu(ctx, categoryIndex, inventorySlot, nestedMenus);
		await nestedMenus.changeMenu(`${HomeMenuIds.CHEST_SWAP_MENU_PREFIX}${categoryIndex}_${inventorySlot}`);
	}

	/**
	 * Build and register the swap target selection sub-menu.
	 * Shows chest items to swap with the selected inventory item.
	 */
	private registerSwapTargetMenu(
		ctx: HomeFeatureHandlerContext,
		categoryIndex: number,
		inventorySlot: number,
		nestedMenus: CrowniclesNestedMenus
	): void {
		const catInfo = CATEGORY_INFO[categoryIndex];
		const chest = ctx.homeData.chest!;

		const categoryChestItems = chest.chestItems.filter(item => item.category === catInfo.category);
		const categoryDepositableItems = chest.depositableItems.filter(item => item.category === catInfo.category);
		const selectedItem = categoryDepositableItems.find(item => item.slot === inventorySlot);
		const menuId = `${HomeMenuIds.CHEST_SWAP_MENU_PREFIX}${categoryIndex}_${inventorySlot}`;

		const swapHeader = i18n.t("commands:report.city.homes.chest.swapHeader", {
			lng: ctx.lng,
			item: selectedItem
				? this.formatChestItem(selectedItem.details, catInfo.category, ctx.lng)
				: "?"
		});

		const rows: ActionRowBuilder<ButtonBuilder>[] = [new ActionRowBuilder<ButtonBuilder>()];
		const { lines: targetLines } = this.addItemSectionWithButtons({
			items: categoryChestItems,
			category: catInfo.category,
			rows,
			emoteIndex: 0,
			customIdPrefix: `${HomeMenuIds.CHEST_SWAP_TARGET_PREFIX}${catInfo.category}_${inventorySlot}_`,
			lng: ctx.lng
		});

		// Back button
		addButtonToRow(rows, new ButtonBuilder()
			.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!)
			.setCustomId(`${HomeMenuIds.CHEST_BACK_TO_DETAIL_PREFIX}${categoryIndex}`)
			.setStyle(ButtonStyle.Secondary));

		nestedMenus.registerMenu(menuId, {
			containers: [
				this.buildV2Container(
					i18n.t("commands:report.city.homes.chest.title", {
						lng: ctx.lng, pseudo: ctx.pseudo
					}),
					StringUtils.joinParagraphs([swapHeader, StringUtils.joinLines(targetLines)]),
					rows
				)
			],
			createCollector: this.createChestCollector(ctx)
		});
	}

	/**
	 * Send a chest action (deposit/withdraw/swap) directly to Core via AsyncPacketSender
	 * and update the menu in-place with the refreshed data.
	 */
	private async sendChestAction(params: {
		ctx: HomeFeatureHandlerContext;
		action: ChestAction;
		slot: number;
		category: ItemCategory;
		nestedMenus: CrowniclesNestedMenus;
		chestSlot?: number;
	}): Promise<void> {
		const {
			ctx, action, slot, category, nestedMenus, chestSlot
		} = params;

		await DiscordMQTT.asyncPacketSender.sendPacketAndHandleResponse(
			ctx.context,
			makePacket(CommandReportHomeChestActionReq, {
				action, slot, itemCategory: category, chestSlot: chestSlot ?? -1
			}),
			async (_responseContext, _packetName, responsePacket) => {
				const response = responsePacket as CommandReportHomeChestActionRes;

				if (!response.success) {
					return;
				}

				// Update chest data in context with fresh data from Core
				if (ctx.homeData.chest) {
					ctx.homeData.chest.chestItems = response.chestItems;
					ctx.homeData.chest.depositableItems = response.depositableItems;
					ctx.homeData.chest.slotsPerCategory = response.slotsPerCategory;
					ctx.homeData.chest.inventoryCapacity = response.inventoryCapacity;
				}
				this.citiesWithMovedEquipment.add(ctx.packet);

				// Re-register the chest categories menu with updated counts
				this.refreshChestCategoriesMenu(ctx, nestedMenus);

				// Rebuild and refresh the category detail view in-place
				const categoryIndex = CATEGORY_INFO.findIndex(c => c.category === category);
				if (categoryIndex !== -1) {
					await this.rebuildCategoryDetailMenu(ctx, categoryIndex, nestedMenus);
				}
			}
		);
	}

	public addSubMenuContainerContent(ctx: HomeFeatureHandlerContext, container: ContainerBuilder): void {
		this.addChestCategoryButtons(ctx, container);
	}

	/**
	 * Build and add category buttons to a V2 container.
	 */
	private addChestCategoryButtons(ctx: HomeFeatureHandlerContext, container: ContainerBuilder): void {
		const chest = ctx.homeData.chest;
		if (!chest) {
			return;
		}

		const buttons: ButtonBuilder[] = [];

		for (let i = 0; i < CATEGORY_INFO.length; i++) {
			const catInfo = CATEGORY_INFO[i];
			const maxSlots = getSlotCountForCategory(chest.slotsPerCategory, catInfo.category);
			if (maxSlots === 0) {
				continue;
			}
			const filledCount = chest.chestItems.filter(item => item.category === catInfo.category).length;
			buttons.push(
				new ButtonBuilder()
					.setCustomId(`${HomeMenuIds.CHEST_CATEGORY_PREFIX}${i}`)
					.setLabel(`${i18n.t(`items:categories.${catInfo.translationKey}`, { lng: ctx.lng })} (${filledCount}/${maxSlots})`)
					.setEmoji(CrowniclesIcons.itemCategories[catInfo.category])
					.setStyle(filledCount > 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)
			);
		}

		// Add plant tab button if garden is available
		if (chest.plantStorage) {
			const plantCount = chest.plantStorage.reduce((sum, s) => sum + s.quantity, 0);
			buttons.push(
				new ButtonBuilder()
					.setCustomId(HomeMenuIds.CHEST_PLANT_TAB)
					.setLabel(`${i18n.t("commands:report.city.homes.chest.plantTabLabel", { lng: ctx.lng })} (${plantCount})`)
					.setEmoji(CrowniclesIcons.city.homeUpgrades.garden)
					.setStyle(plantCount > 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)
			);
		}

		buttons.push(
			new ButtonBuilder()
				.setCustomId(HomeMenuIds.BACK_TO_HOME)
				.setLabel(i18n.t("commands:report.city.homes.backToHome", { lng: ctx.lng }))
				.setEmoji(CrowniclesIcons.collectors.back)
				.setStyle(ButtonStyle.Danger)
		);

		// Split buttons into rows of max 5 (Discord limit)
		container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
		for (let i = 0; i < buttons.length; i += DiscordConstants.MAX_BUTTONS_PER_ROW) {
			container.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>()
				.addComponents(buttons.slice(i, i + DiscordConstants.MAX_BUTTONS_PER_ROW)));
		}
	}

	public getSubMenuDescription(ctx: HomeFeatureHandlerContext): string {
		const chest = ctx.homeData.chest;
		const hasItems = chest && chest.chestItems.length > 0;

		return hasItems
			? i18n.t("commands:report.city.homes.chest.descriptionWithItems", { lng: ctx.lng })
			: i18n.t("commands:report.city.homes.chest.descriptionEmpty", { lng: ctx.lng });
	}

	public getSubMenuTitle(ctx: HomeFeatureHandlerContext, pseudo: string): string {
		return i18n.t("commands:report.city.homes.chest.title", {
			lng: ctx.lng, pseudo
		});
	}
}
