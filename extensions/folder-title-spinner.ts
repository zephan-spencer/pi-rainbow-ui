import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const RUNNING_FRAMES = [
	"🌈 ⠋",
	"🌈 ⠙",
	"🌈 ⠹",
	"🌈 ⠸",
	"🌈 ⠼",
	"🌈 ⠴",
	"🌈 ⠦",
	"🌈 ⠧",
	"🌈 ⠇",
	"🌈 ⠏",
];
const IDLE_FRAMES = ["", "·", "˙", "∘", "○", "◉", "●", "🔴", "●", "◉", "○", "∘", "˙", "·"];
const FRAME_INTERVAL_MS = 100;

function folderName(cwd: string): string {
	const name = path.basename(cwd);
	return name || cwd;
}

export default function (_pi: ExtensionAPI) {
	let timer: ReturnType<typeof setInterval> | undefined;
	let frameIndex = 0;
	let running = false;
	let currentFolder = folderName(process.cwd());

	const renderTitle = (ctx: { ui: { setTitle(title: string): void } }) => {
		const frames = running ? RUNNING_FRAMES : IDLE_FRAMES;
		const frame = frames[frameIndex % frames.length]!;
		ctx.ui.setTitle(frame ? `${frame} ${currentFolder}` : currentFolder);
	};

	const startAnimation = (ctx: { ui: { setTitle(title: string): void } }) => {
		if (timer) {
			renderTitle(ctx);
			return;
		}
		renderTitle(ctx);
		timer = setInterval(() => {
			const frames = running ? RUNNING_FRAMES : IDLE_FRAMES;
			frameIndex = (frameIndex + 1) % frames.length;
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
		running = isRunning;
		frameIndex = 0;
		startAnimation(ctx);
	};

	_pi.on("session_start", (_event, ctx) => {
		currentFolder = folderName(ctx.cwd);
		running = false;
		frameIndex = 0;
		startAnimation(ctx);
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
