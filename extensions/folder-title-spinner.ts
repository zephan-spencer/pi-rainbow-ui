import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const RUNNING_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const FRAME_INTERVAL_MS = 100;

function folderName(cwd: string): string {
	const name = path.basename(cwd);
	return name || cwd;
}

export default function (_pi: ExtensionAPI) {
	let timer: ReturnType<typeof setInterval> | undefined;
	let frameIndex = 0;
	let currentFolder = folderName(process.cwd());

	const renderTitle = (ctx: { ui: { setTitle(title: string): void } }) => {
		const frame = RUNNING_FRAMES[frameIndex % RUNNING_FRAMES.length]!;
		ctx.ui.setTitle(`${frame} ${currentFolder}`);
	};

	const startAnimation = (ctx: { ui: { setTitle(title: string): void } }) => {
		if (timer) {
			renderTitle(ctx);
			return;
		}
		renderTitle(ctx);
		timer = setInterval(() => {
			frameIndex = (frameIndex + 1) % RUNNING_FRAMES.length;
			renderTitle(ctx);
		}, FRAME_INTERVAL_MS);
	};

	const stopAnimation = (ctx: { ui: { setTitle(title: string): void } }) => {
		if (timer) {
			clearInterval(timer);
			timer = undefined;
		}
		frameIndex = 0;
		ctx.ui.setTitle(currentFolder);
	};

	const setPhase = (ctx: { ui: { setTitle(title: string): void } }, isRunning: boolean) => {
		frameIndex = 0;
		if (isRunning) startAnimation(ctx);
		else stopAnimation(ctx);
	};

	_pi.on("session_start", (_event, ctx) => {
		currentFolder = folderName(ctx.cwd);
		setPhase(ctx, false);
	});

	_pi.on("agent_start", (_event, ctx) => {
		setPhase(ctx, true);
	});

	_pi.on("agent_settled", (_event, ctx) => {
		setPhase(ctx, false);
	});

	_pi.on("session_shutdown", (_event, ctx) => {
		stopAnimation(ctx);
	});
}
