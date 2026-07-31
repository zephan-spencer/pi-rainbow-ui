import {
	CustomEditor,
	type ExtensionAPI,
	type KeybindingsManager,
} from "@earendil-works/pi-coding-agent";
import { type EditorTheme, type TUI, truncateToWidth } from "@earendil-works/pi-tui";

const RESET_FG = "\x1b[39m";
const FRAME_INTERVAL_MS = 80;

function stripAnsi(value: string): string {
	return value
		.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
		.replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
		.replace(/\x1b_[^\x07]*(?:\x07|\x1b\\)/g, "");
}

function isHorizontalBorder(line: string): boolean {
	const plain = stripAnsi(line);
	return plain.includes("─") && (plain.startsWith("─") || plain.startsWith("↑") || plain.startsWith("↓"));
}

function hsvToRgb(hue: number, saturation: number, value: number): [number, number, number] {
	const h = ((hue % 360) + 360) % 360 / 60;
	const c = value * saturation;
	const x = c * (1 - Math.abs((h % 2) - 1));
	const m = value - c;
	const [r, g, b] =
		h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
	return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function colorRgb([r, g, b]: [number, number, number], text: string): string {
	return `\x1b[38;2;${r};${g};${b}m${text}${RESET_FG}`;
}

/** A full-width editor with a rainbow chase while working and a red breath while idle. */
class RainbowBoxEditor extends CustomEditor {
	private working = false;
	private frame = 0;
	private animationTimer: ReturnType<typeof setInterval> | undefined;

	constructor(tui: TUI, theme: EditorTheme, keybindings: KeybindingsManager) {
		super(tui, theme, keybindings, { paddingX: 0 });
	}

	setWorking(working: boolean): void {
		if (this.working !== working) {
			this.working = working;
			this.frame = 0;
		}
		this.startAnimation();
		this.tui.requestRender();
	}

	private startAnimation(): void {
		if (this.animationTimer) return;
		this.animationTimer = setInterval(() => {
			this.frame++;
			this.tui.requestRender();
		}, FRAME_INTERVAL_MS);
	}

	private stopAnimation(): void {
		if (!this.animationTimer) return;
		clearInterval(this.animationTimer);
		this.animationTimer = undefined;
	}

	private perimeterIndex(row: number, column: number, width: number, height: number): number {
		if (row === 0) return column;
		if (column === width - 1) return width + row - 1;
		if (row === height - 1) return width + height - 1 + (width - 2 - column);
		return width + height - 1 + width - 1 + (height - 2 - row);
	}

	private borderCell(character: string, index: number, perimeterLength: number): string {
		const length = Math.max(1, perimeterLength);
		if (this.working) {
			const hue = (index / length) * 360 + this.frame * 6;
			const pulse = 0.82 + 0.18 * ((Math.sin((index - this.frame * 1.5) * 0.35) + 1) / 2);
			return colorRgb(hsvToRgb(hue, 0.9, pulse), character);
		}

		// Breathe the whole border in sync instead of chasing red around it.
		// The absolute sine has a sharp turn at black, so it bounces right back.
		const strength = Math.abs(Math.sin(this.frame * 0.08));
		// Keep the fade entirely in red; don't switch to the terminal's gray
		// border at the dim end.
		return colorRgb([Math.round(255 * strength), 0, 0], character);
	}

	private makeBorderLine(
		row: 0 | 1,
		source: string,
		outerWidth: number,
		boxHeight: number,
	): string {
		const innerWidth = outerWidth - 2;
		const sourceText = stripAnsi(source);
		const interior = truncateToWidth(sourceText, innerWidth, "─", true);
		const perimeterLength = Math.max(1, 2 * (outerWidth + boxHeight) - 4);
		let line = "";

		for (let column = 0; column < outerWidth; column++) {
			let character = interior[column - 1] ?? "─";
			if (row === 0 && column === 0) character = "╭";
			else if (row === 0 && column === outerWidth - 1) character = "╮";
			else if (row === 1 && column === 0) character = "╰";
			else if (row === 1 && column === outerWidth - 1) character = "╯";

			const index = this.perimeterIndex(row === 0 ? 0 : boxHeight - 1, column, outerWidth, boxHeight);
			line += this.borderCell(character, index, perimeterLength);
		}
		return line;
	}

	render(width: number): string[] {
		if (width < 3) return super.render(width);

		const innerWidth = width - 2;
		const parentLines = super.render(innerWidth);
		if (parentLines.length === 0) return parentLines;

		// Editor.render() emits the bottom border before any autocomplete rows.
		const bottomIndex = parentLines.findIndex((line, index) => index > 0 && isHorizontalBorder(line));
		const boxBottom = bottomIndex >= 0 ? bottomIndex : parentLines.length - 1;
		const boxHeight = boxBottom + 1;
		const result: string[] = [];

		for (let index = 0; index < parentLines.length; index++) {
			const line = parentLines[index]!;
			if (index === 0) {
				result.push(this.makeBorderLine(0, line, width, boxHeight));
			} else if (index === boxBottom) {
				result.push(this.makeBorderLine(1, line, width, boxHeight));
			} else if (index < boxBottom) {
				const interior = truncateToWidth(line, innerWidth, "", true);
				const perimeterLength = Math.max(1, 2 * (width + boxHeight) - 4);
				const left = this.borderCell("│", this.perimeterIndex(index, 0, width, boxHeight), perimeterLength);
				const right = this.borderCell("│", this.perimeterIndex(index, width - 1, width, boxHeight), perimeterLength);
				result.push(`${left}${interior}${right}`);
			} else {
				// Keep autocomplete below the box, aligned with its interior.
				result.push(` ${truncateToWidth(line, innerWidth, "", true)} `);
			}
		}

		return result;
	}

	dispose(): void {
		this.stopAnimation();
	}
}

export default function (pi: ExtensionAPI) {
	let currentEditor: RainbowBoxEditor | undefined;
	let working = false;

	pi.on("session_start", (_event, ctx) => {
		ctx.ui.setEditorComponent((tui, theme, keybindings) => {
			currentEditor = new RainbowBoxEditor(tui, theme, keybindings);
			currentEditor.setWorking(working);
			return currentEditor;
		});
	});

	pi.on("agent_start", () => {
		working = true;
		currentEditor?.setWorking(true);
	});

	pi.on("agent_settled", () => {
		working = false;
		currentEditor?.setWorking(false);
	});

	pi.on("session_shutdown", () => {
		working = false;
		currentEditor?.dispose();
		currentEditor = undefined;
	});
}
