/**
 * The listed fields of a packet that hold something. A field explicitly set to undefined would erase the default
 * of the packet it is copied to, so an absent one has to stay out of the object altogether.
 */
export function presentFields<Source extends object, Key extends keyof Source>(source: Source, keys: readonly Key[]): Partial<Pick<Source, Key>> {
	const present: Partial<Pick<Source, Key>> = {};
	for (const key of keys) {
		const value = source[key];
		if (value !== undefined && value !== null) {
			present[key] = value;
		}
	}
	return present;
}
