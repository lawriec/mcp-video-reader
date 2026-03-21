import * as path from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfmpeg } from "../utils/ffmpeg-runner.js";
import { validateFilePath, validateOutputPath } from "../utils/validators.js";

const ALLOWED_AUDIO_FORMATS = ["mp3", "aac", "flac", "wav", "ogg"] as const;
type AudioFormat = (typeof ALLOWED_AUDIO_FORMATS)[number];

const AUDIO_CODEC: Record<AudioFormat, string> = {
  mp3: "libmp3lame",
  aac: "aac",
  flac: "flac",
  wav: "pcm_s16le",
  ogg: "libvorbis",
};

export async function handleExtractAudio(args: {
  file_path: string;
  output_format?: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const fmt = ((args.output_format ?? "mp3").toLowerCase()) as AudioFormat;
    if (!ALLOWED_AUDIO_FORMATS.includes(fmt)) {
      throw new Error(
        `output_format must be one of: ${ALLOWED_AUDIO_FORMATS.join(", ")}`
      );
    }

    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, path.extname(filePath))}_audio.${fmt}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    await runFfmpeg([
      "-i", filePath,
      "-vn",
      "-c:a", AUDIO_CODEC[fmt],
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Extracted audio from ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleStripAudio(args: {
  file_path: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const ext = path.extname(filePath);
    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, ext)}_noaudio${ext}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    await runFfmpeg([
      "-i", filePath,
      "-an",
      "-c:v", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Stripped audio from ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleAdjustVolume(args: {
  file_path: string;
  volume: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    if (!Number.isFinite(args.volume) || args.volume < 0) {
      throw new Error(
        "volume must be a non-negative number (1.0 = original, 2.0 = double, 0.5 = half)"
      );
    }

    const ext = path.extname(filePath);
    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, ext)}_volume${ext}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    await runFfmpeg([
      "-i", filePath,
      "-af", `volume=${args.volume}`,
      "-c:v", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Adjusted volume (×${args.volume}) for ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}
