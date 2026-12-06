import { ShaderBackground } from "./static-mesh-gradient-sunset";

export default function ShaderBackgroundDemo() {
	return (
		<div className="relative h-screen w-full overflow-hidden">
			<ShaderBackground className="h-full w-full" />
		</div>
	);
}
