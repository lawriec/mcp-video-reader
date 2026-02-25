import * as fs from "node:fs";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfprobe } from "../utils/ffmpeg-runner.js";
import { validateFilePath } from "../utils/validators.js";

export async function handleGetVideoInfo(args: {
  file_path: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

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

    const audioStream = probe.streams?.find(
      (s: { codec_type: string }) => s.codec_type === "audio"
    );
    const format = probe.format || {};
    const stat = fs.statSync(filePath);

    const duration = parseFloat(format.duration || videoStream.duration || "0");
    const width = videoStream.width;
    const height = videoStream.height;

    // Parse fps from r_frame_rate (e.g. "30000/1001")
    let fps = 0;
    if (videoStream.r_frame_rate) {
      const [num, den] = videoStream.r_frame_rate.split("/").map(Number);
      if (den) fps = Math.round((num / den) * 100) / 100;
    }

    const lines = [
      `File: ${filePath}`,
      `Duration: ${formatDuration(duration)} (${duration.toFixed(2)}s)`,
      `Resolution: ${width}x${height}`,
      `Frame rate: ${fps} fps`,
      `Video codec: ${videoStream.codec_name || "unknown"}`,
      audioStream
        ? `Audio codec: ${audioStream.codec_name || "unknown"}`
        : "Audio: none",
      `Bitrate: ${formatBitrate(parseInt(format.bit_rate || "0", 10))}`,
      `File size: ${formatFileSize(stat.size)}`,
      `Format: ${format.format_long_name || format.format_name || "unknown"}`,
    ];

    return {
      content: [{ type: "text", text: lines.join("\n") }],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: msg }],
      isError: true,
    };
  }
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatBitrate(bps: number): string {
  if (!bps) return "unknown";
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(0)} kbps`;
  return `${bps} bps`;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} bytes`;
}
