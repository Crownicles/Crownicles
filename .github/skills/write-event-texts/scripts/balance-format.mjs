export const percent = value => `${Math.round(value * 100)} %`;
export const signed = value => `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;

/**
 * Names a list of profiles: every profile, every real profile, or their ids
 */
export function profileList(ids, context) {
	const all = context.data.profiles.map(profile => profile.id);
	const real = context.data.profiles.filter(profile => profile.weight > 0).map(profile => profile.id);
	if (ids.length === all.length) {
		return "every profile";
	}
	if (real.every(id => ids.includes(id))) {
		const variants = ids.filter(id => !real.includes(id));
		return `every real profile${variants.length > 0 ? ` and ${variants.join(", ")}` : ""}`;
	}
	return ids.join(", ");
}
