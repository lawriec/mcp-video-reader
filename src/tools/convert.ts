import * as path from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfmpeg } from "../utils/ffmpeg-runner.js";
import { validateFilePath, validateOutputPath } from "../utils/validators.js";

const ALLOWED_FORMATS = ["mp4", "mkv", "webm", "avi", "mov"] as const;
const ALLOWED_CODECS = ["h264", "h265", "vp9", "av1", "copy"] as const;

type VideoFormat = (typeof ALLOWED_FORMATS)[number];
type VideoCodec = (typeof ALLOWED_CODECS)[number];

const CODEC_ENCODER: Record<string, string> = {
  h264: "libx264",
  h265: "libx265",
  vp9: "libvpx-vp9",
  av1: "libaom-av1",
  copy: "copy",
};

export async function handleConvertVideo(args: {
  file_path: string;
  output_format: string;
  codec?: string;
  crf?: number;
  bitrate?: string;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    const fmt = (args.output_format ?? "").toLowerCase() as VideoFormat;
    if (!ALLOWED_FORMATS.includes(fmt)) {
      throw new Error(
        `output_format must be one of: ${ALLOWED_FORMATS.join(", ")}`
      );
    }

    const codec = args.codec ? args.codec.toLowerCase() as VideoCodec : undefined;
    if (codec !== undefined && !ALLOWED_CODECS.includes(codec)) {
      throw new Error(`codec must be one of: ${ALLOWED_CODECS.join(", ")}`);
    }

    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, path.extname(filePath))}_converted.${fmt}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    const ffArgs: string[] = ["-i", filePath, "-y"];

    if (codec) {
      ffArgs.push("-c:v", CODEC_ENCODER[codec]);
    }

    if (args.crf !== undefined) {
      if (!Number.isFinite(args.crf) || args.crf < 0 || args.crf > 63) {
        throw new Error("crf must be a number between 0 and 63");
      }
      ffArgs.push("-crf", String(Math.round(args.crf)));
    }

    if (args.bitrate !== undefined) {
      if (!/^\d+[kKmM]?$/.test(args.bitrate)) {
        throw new Error(
          "bitrate must be a number optionally followed by k or M (e.g. '2000k', '5M')"
        );
      }
      ffArgs.push("-b:v", args.bitrate);
    }

    // Copy audio track unchanged
    ffArgs.push("-c:a", "copy", outputPath);

    await runFfmpeg(ffArgs);

    return {
      content: [
        {
          type: "text",
          text: `Converted: ${filePath}\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}
