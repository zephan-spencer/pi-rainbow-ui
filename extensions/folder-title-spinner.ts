import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// A compact one-line 3×3 dot matrix: one dot travels around the square,
// then through the center. Each braille cell supplies one vertical column.
const EMPTY_CELL = "⠀";
const DOT_ROWS = ["⠁", "⠂", "⠄"];
const RUNNING_FRAMES = [
	`${DOT_ROWS[0]}${EMPTY_CELL}${EMPTY_CELL}`,
	`${EMPTY_CELL}${DOT_ROWS[0]}${EMPTY_CELL}`,
	`${EMPTY_CELL}${EMPTY_CELL}${DOT_ROWS[0]}`,
	`${EMPTY_CELL}${EMPTY_CELL}${DOT_ROWS[1]}`,
	`${EMPTY_CELL}${EMPTY_CELL}${DOT_ROWS[2]}`,
	`${EMPTY_CELL}${DOT_ROWS[2]}${EMPTY_CELL}`,
	`${DOT_ROWS[2]}${EMPTY_CELL}${EMPTY_CELL}`,
	`${DOT_ROWS[1]}${EMPTY_CELL}${EMPTY_CELL}`,
	`${DOT_ROWS[1]}${DOT_ROWS[1]}${DOT_ROWS[1]}`,
];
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
