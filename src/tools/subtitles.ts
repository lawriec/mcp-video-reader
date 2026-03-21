import * as path from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfmpeg } from "../utils/ffmpeg-runner.js";
import { validateFilePath, validateOutputPath } from "../utils/validators.js";

const ALLOWED_SUBTITLE_FORMATS = ["srt", "vtt", "ass"] as const;
type SubtitleFormat = (typeof ALLOWED_SUBTITLE_FORMATS)[number];

/**
 * Escape a file path for use in an ffmpeg filter string value.
 * On Windows, drive-letter colons conflict with filter syntax.
 */
function escapeFilterPath(p: string): string {
  // Convert backslashes to forward slashes, then escape the drive colon
  return p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:");
}

export async function handleExtractSubtitles(args: {
  file_path: string;
  stream_index?: number;
  output_format?: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const fmt = ((args.output_format ?? "srt").toLowerCase()) as SubtitleFormat;
    if (!ALLOWED_SUBTITLE_FORMATS.includes(fmt)) {
      throw new Error(
        `output_format must be one of: ${ALLOWED_SUBTITLE_FORMATS.join(", ")}`
      );
    }

    const streamIndex = args.stream_index ?? 0;
    if (!Number.isInteger(streamIndex) || streamIndex < 0) {
      throw new Error("stream_index must be a non-negative integer");
    }

    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, path.extname(filePath))}_subtitles.${fmt}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    await runFfmpeg([
      "-i", filePath,
      "-map", `0:s:${streamIndex}`,
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Extracted subtitle stream ${streamIndex} from ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleEmbedSubtitles(args: {
  file_path: string;
  subtitle_path: string;
  output_path?: string;
  output_format?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);
    const subtitlePath = validateFilePath(args.subtitle_path);

    const ext = path.extname(filePath).toLowerCase();
    const fmt = (args.output_format ?? "").toLowerCase() || ext.slice(1) || "mkv";
    const allowed = ["mp4", "mkv", "mov"];
    if (!allowed.includes(fmt)) {
      throw new Error(
        "embed_subtitles supports output formats: mp4, mkv, mov. " +
          "For mp4/mov use subtitle codec mov_text; for mkv any format is supported."
      );
    }

    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, path.extname(filePath))}_subtitled.${fmt}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    // mov_text for mp4/mov containers; copy for mkv
    const subCodec = fmt === "mkv" ? "copy" : "mov_text";

    await runFfmpeg([
      "-i", filePath,
      "-i", subtitlePath,
      "-c:v", "copy",
      "-c:a", "copy",
      "-c:s", subCodec,
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text:
            `Embedded subtitles from ${subtitlePath} into ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleBurnSubtitles(args: {
  file_path: string;
  subtitle_path: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);
    const subtitlePath = validateFilePath(args.subtitle_path);

    const ext = path.extname(filePath);
    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, ext)}_burned${ext}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    // The subtitles filter requires the path escaped for filter syntax
    const escapedSubPath = escapeFilterPath(subtitlePath);

    await runFfmpeg([
      "-i", filePath,
      "-vf", `subtitles='${escapedSubPath}'`,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text:
            `Burned subtitles from ${subtitlePath} into ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}
