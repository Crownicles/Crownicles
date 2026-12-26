declare module "*.svg" {
	const source: number | import("expo-image").ImageSource;
	export default source;
}

declare module "*.png" {
	const source: number | import("expo-image").ImageSource;
	export default source;
}

declare module "*.webp" {
	const source: number;
	export default source;
}
