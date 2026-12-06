export const logger = {
	// A warning, not an error: browsers without WebGPU land here and the page
	// still works with its static fallback.
	error: (message: string, error: unknown) => {
		console.warn(message, error);
	},
};
