import * as path from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfmpeg, runFfprobe } from "../utils/ffmpeg-runner.js";
import { validateFilePath, validateOutputPath } from "../utils/validators.js";

/** Escape a string for use as an ffmpeg drawtext filter value. */
function escapeDrawtext(text: string): string {
  // Escape backslash first, then colon (filter separator), then single quote
  return text.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

/**
 * Build a chain of atempo filters for the given speed.
 * atempo only accepts 0.5–2.0, so extreme speeds require chaining.
 */
function buildAtempoChain(speed: number): string {
  const filters: string[] = [];
  let s = speed;
  while (s > 2.0) {
    filters.push("atempo=2.0");
    s /= 2.0;
  }
  while (s < 0.5) {
    filters.push("atempo=0.5");
    s /= 0.5;
  }
  filters.push(`atempo=${s.toFixed(6)}`);
  return filters.join(",");
}

function defaultOutput(
  filePath: string,
  suffix: string,
  ext?: string
): string {
  const e = ext ?? path.extname(filePath);
  return path.join(
    path.dirname(filePath),
    `${path.basename(filePath, path.extname(filePath))}${suffix}${e}`
  );
}

export async function handleResizeVideo(args: {
  file_path: string;
  width?: number;
  height?: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const w = args.width ?? -1;
    const h = args.height ?? -1;

    if (w === -1 && h === -1) {
      throw new Error("At least one of width or height must be specified");
    }
    if (w !== -1 && (!Number.isInteger(w) || w <= 0)) {
      throw new Error("width must be a positive integer");
    }
    if (h !== -1 && (!Number.isInteger(h) || h <= 0)) {
      throw new Error("height must be a positive integer");
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, "_resized");

    // -1 tells ffmpeg to keep aspect ratio
    await runFfmpeg([
      "-i", filePath,
      "-vf", `scale=${w}:${h}`,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Resized ${filePath} (${w === -1 ? "auto" : w}×${h === -1 ? "auto" : h})\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleCropVideo(args: {
  file_path: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    if (!Number.isInteger(args.width) || args.width <= 0) {
      throw new Error("width must be a positive integer");
    }
    if (!Number.isInteger(args.height) || args.height <= 0) {
      throw new Error("height must be a positive integer");
    }
    const x = args.x ?? 0;
    const y = args.y ?? 0;
    if (!Number.isInteger(x) || x < 0) {
      throw new Error("x must be a non-negative integer");
    }
    if (!Number.isInteger(y) || y < 0) {
      throw new Error("y must be a non-negative integer");
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, "_cropped");

    await runFfmpeg([
      "-i", filePath,
      "-vf", `crop=${args.width}:${args.height}:${x}:${y}`,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Cropped ${filePath} to ${args.width}×${args.height} at (${x},${y})\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleRotateVideo(args: {
  file_path: string;
  rotation: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const allowed = [90, 180, 270];
    if (!allowed.includes(args.rotation)) {
      throw new Error("rotation must be 90, 180, or 270 (degrees clockwise)");
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, `_rotated${args.rotation}`);

    // transpose=1 = 90° CW, transpose=2 = 90° CCW
    // 180° = two 90° CW transposes; 270° = one 90° CCW
    let vf: string;
    if (args.rotation === 90) {
      vf = "transpose=1";
    } else if (args.rotation === 270) {
      vf = "transpose=2";
    } else {
      vf = "transpose=1,transpose=1";
    }

    await runFfmpeg([
      "-i", filePath,
      "-vf", vf,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Rotated ${filePath} by ${args.rotation}°\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleAdjustVideo(args: {
  file_path: string;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    // ffmpeg eq filter ranges
    const brightness = args.brightness ?? 0; // -1.0 to 1.0
    const contrast = args.contrast ?? 1;     // -1000.0 to 1000.0
    const saturation = args.saturation ?? 1; // 0.0 to 3.0

    if (!Number.isFinite(brightness) || brightness < -1 || brightness > 1) {
      throw new Error("brightness must be between -1.0 and 1.0");
    }
    if (!Number.isFinite(contrast) || contrast < -1000 || contrast > 1000) {
      throw new Error("contrast must be between -1000.0 and 1000.0");
    }
    if (!Number.isFinite(saturation) || saturation < 0 || saturation > 3) {
      throw new Error("saturation must be between 0.0 and 3.0");
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, "_adjusted");

    await runFfmpeg([
      "-i", filePath,
      "-vf",
      `eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text:
            `Adjusted ${filePath}\n` +
            `  brightness=${brightness} contrast=${contrast} saturation=${saturation}\n` +
            `→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleAddTextOverlay(args: {
  file_path: string;
  text: string;
  x?: number;
  y?: number;
  font_size?: number;
  color?: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    if (!args.text || typeof args.text !== "string") {
      throw new Error("text must be a non-empty string");
    }
    if (args.text.length > 500) {
      throw new Error("text must be 500 characters or fewer");
    }

    const x = args.x ?? 10;
    const y = args.y ?? 10;
    const fontSize = args.font_size ?? 24;
    const color = args.color ?? "white";

    if (!Number.isInteger(x) || x < 0) {
      throw new Error("x must be a non-negative integer");
    }
    if (!Number.isInteger(y) || y < 0) {
      throw new Error("y must be a non-negative integer");
    }
    if (!Number.isInteger(fontSize) || fontSize < 1 || fontSize > 500) {
      throw new Error("font_size must be a positive integer up to 500");
    }
    // Restrict color to safe alphanumeric + hash values only
    if (!/^[a-zA-Z0-9#]+$/.test(color)) {
      throw new Error(
        "color must be a color name (e.g. 'white', 'red') or hex value (e.g. '#FFFFFF')"
      );
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, "_text");

    const escaped = escapeDrawtext(args.text);
    const drawtext =
      `drawtext=text='${escaped}':x=${x}:y=${y}:fontsize=${fontSize}:fontcolor=${color}`;

    await runFfmpeg([
      "-i", filePath,
      "-vf", drawtext,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Added text overlay to ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleChangeSpeed(args: {
  file_path: string;
  speed: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    if (!Number.isFinite(args.speed) || args.speed <= 0) {
      throw new Error(
        "speed must be a positive number (e.g. 2.0 = 2× faster, 0.5 = half speed)"
      );
    }
    if (args.speed < 0.01 || args.speed > 100) {
      throw new Error("speed must be between 0.01 and 100");
    }

    const ext = path.extname(filePath);
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, `_${args.speed}x`);

    // Probe for audio stream
    const { stdout } = await runFfprobe([
      "-v", "quiet",
      "-print_format", "json",
      "-show_streams",
      filePath,
    ]);
    const probe = JSON.parse(stdout);
    const hasAudio = probe.streams?.some(
      (s: { codec_type: string }) => s.codec_type === "audio"
    );

    // setpts=(1/speed)*PTS speeds up or slows down video
    const vf = `setpts=${(1 / args.speed).toFixed(6)}*PTS`;

    const ffArgs: string[] = ["-i", filePath];

    if (hasAudio) {
      ffArgs.push("-vf", vf, "-af", buildAtempoChain(args.speed));
    } else {
      ffArgs.push("-vf", vf, "-an");
    }

    ffArgs.push("-y", outputPath);
    void ext; // used implicitly via defaultOutput

    await runFfmpeg(ffArgs);

    return {
      content: [
        {
          type: "text",
          text: `Changed speed of ${filePath} to ${args.speed}×\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleGenerateThumbnailGrid(args: {
  file_path: string;
  columns?: number;
  rows?: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const cols = args.columns ?? 4;
    const rows = args.rows ?? 3;

    if (!Number.isInteger(cols) || cols < 1 || cols > 20) {
      throw new Error("columns must be an integer between 1 and 20");
    }
    if (!Number.isInteger(rows) || rows < 1 || rows > 20) {
      throw new Error("rows must be an integer between 1 and 20");
    }

    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOutput(filePath, "_grid", ".jpg");

    // Probe duration to compute frame rate for even coverage
    const { stdout } = await runFfprobe([
      "-v", "quiet",
      "-print_format", "json",
      "-show_format",
      "-show_streams",
      filePath,
    ]);
    const probe = JSON.parse(stdout);
    const duration = parseFloat(
      probe.format?.duration ??
        probe.streams?.find(
          (s: { codec_type: string }) => s.codec_type === "video"
        )?.duration ??
        "0"
    );

    const totalFrames = cols * rows;
    if (duration <= 0) {
      throw new Error(
        "Could not determine video duration. The file may be corrupt."
      );
    }

    // fps=N/duration selects N evenly-spaced frames, scale to 320px wide, tile
    const fps = totalFrames / duration;
    const vf = `fps=${fps.toFixed(6)},scale=320:-1,tile=${cols}x${rows}`;

    await runFfmpeg([
      "-i", filePath,
      "-vf", vf,
      "-frames:v", "1",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Generated ${cols}×${rows} thumbnail grid from ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}
