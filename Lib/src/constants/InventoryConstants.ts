export abstract class InventoryConstants {
	// Outside the equipped (0) and ordinary reserve (> 0) slots, even when capacity changes.
	static readonly REMEDY_POCKET = -1;

	static readonly POTION_DEFAULT_ID = 0;

	static readonly OBJECT_DEFAULT_ID = 0;

	static readonly ITEMS_MAPPER = [
		1,
		1.5,
		2.1,
		2.8,
		3.6,
		4.5,
		5.5,
		6.6,
		6.7
	];

	static readonly DEFAULT_SLOT_VALUE = 0;
}
