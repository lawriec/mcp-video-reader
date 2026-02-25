import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfprobe } from "../utils/ffmpeg-runner.js";
import { extractFrames } from "../utils/frame-extractor.js";
import {
  validateFilePath,
  validateNumFrames,
  validateTimeRange,
} from "../utils/validators.js";

export async function handleExtractFrames(args: {
  file_path: string;
  num_frames?: number;
  start_time?: number;
  end_time?: number;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);
    const numFrames = validateNumFrames(args.num_frames);

    // Get video duration for range validation
    const { stdout } = await runFfprobe([
      "-v", "quiet",
      "-print_format", "json",
      "-show_format",
      "-show_streams",
      filePath,
    ]);

    const probe = JSON.parse(stdout);
    const videoStream = probe.streams?.find(
      (s: { codec_type: string }) => s.codec_type === "video"
    );

    if (!videoStream) {
      return {
        content: [
          {
            type: "text",
            text: "No video stream found in this file. It may be audio-only.",
          },
        ],
        isError: true,
      };
    }

    const duration = parseFloat(
      probe.format?.duration || videoStream.duration || "0"
    );
    if (duration <= 0) {
      return {
        content: [
          {
            type: "text",
            text: "Could not determine video duration. The file may be corrupt.",
          },
        ],
        isError: true,
      };
    }

    const { start, end } = validateTimeRange(
      args.start_time,
      args.end_time,
      duration
    );

    const frames = await extractFrames(filePath, numFrames, start, end);

    if (frames.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: `No frames could be extracted from ${filePath} between ${start}s and ${end}s.`,
          },
        ],
        isError: true,
      };
    }

    const summary =
      `Extracted ${frames.length} frame(s) from ${filePath}\n` +
      `Range: ${start}s - ${end}s (duration: ${duration.toFixed(2)}s)`;

    const content: CallToolResult["content"] = [
      { type: "text", text: summary },
    ];

    for (const frame of frames) {
      content.push({
        type: "text",
        text: `Frame ${frame.index + 1} at ${frame.timestamp}s`,
      });
      content.push({
        type: "image",
        data: frame.data,
        mimeType: "image/jpeg",
      });
    }

    return { content };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: msg }],
      isError: true,
    };
  }
}
