import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { runFfmpeg } from "./ffmpeg-runner.js";

export interface ExtractedFrame {
  index: number;
  timestamp: number;
  data: string; // base64-encoded JPEG
}

export interface SavedFrame {
  index: number;
  timestamp: number;
  filePath: string;
}

/**
 * Extract evenly-spaced frames from a video file.
 */
export async function extractFrames(
  filePath: string,
  numFrames: number,
  start: number,
  end: number
): Promise<ExtractedFrame[]> {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "mcp-video-reader-")
  );

  try {
    const rangeDuration = end - start;
    const fps = numFrames / rangeDuration;

    const args = [
      "-y",
      "-ss", String(start),
      "-to", String(end),
      "-i", filePath,
      "-vf", `fps=${fps}`,
      "-q:v", "5",
      path.join(tmpDir, "frame_%04d.jpg"),
    ];

    await runFfmpeg(args);

    return readFramesFromDir(tmpDir, start, rangeDuration, numFrames);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Extract a single frame at a specific timestamp.
 */
export async function extractFrameAt(
  filePath: string,
  timestamp: number
): Promise<ExtractedFrame> {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "mcp-video-reader-")
  );

  try {
    const outputPath = path.join(tmpDir, "frame.jpg");
    const args = [
      "-y",
      "-ss", String(timestamp),
      "-i", filePath,
      "-frames:v", "1",
      "-q:v", "5",
      outputPath,
    ];

    await runFfmpeg(args);

    if (!fs.existsSync(outputPath)) {
      throw new Error(
        `No frame extracted at timestamp ${timestamp}s. ` +
          "The timestamp may be beyond the video duration."
      );
    }

    const data = fs.readFileSync(outputPath).toString("base64");
    return { index: 0, timestamp, data };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Extract evenly-spaced frames and save to a directory on disk.
 * Returns file paths instead of base64 data.
 */
export async function extractFramesToDir(
  filePath: string,
  numFrames: number,
  start: number,
  end: number,
  outputDir: string
): Promise<SavedFrame[]> {
  const rangeDuration = end - start;
  const fps = numFrames / rangeDuration;

  const args = [
    "-y",
    "-ss", String(start),
    "-to", String(end),
    "-i", filePath,
    "-vf", `fps=${fps}`,
    "-q:v", "5",
    path.join(outputDir, "frame_%04d.jpg"),
  ];

  await runFfmpeg(args);

  return listSavedFrames(outputDir, start, rangeDuration);
}

/**
 * Extract a single frame at a specific timestamp and save to a directory on disk.
 */
export async function extractFrameAtToDir(
  filePath: string,
  timestamp: number,
  outputDir: string
): Promise<SavedFrame> {
  const outputPath = path.join(outputDir, `frame_at_${timestamp}s.jpg`);
  const args = [
    "-y",
    "-ss", String(timestamp),
    "-i", filePath,
    "-frames:v", "1",
    "-q:v", "5",
    outputPath,
  ];

  await runFfmpeg(args);

  if (!fs.existsSync(outputPath)) {
    throw new Error(
      `No frame extracted at timestamp ${timestamp}s. ` +
        "The timestamp may be beyond the video duration."
    );
  }

  return { index: 0, timestamp, filePath: outputPath };
}

/**
 * Read extracted frame files from a directory and return as base64.
 */
function readFramesFromDir(
  dir: string,
  startTime: number,
  rangeDuration: number,
  numFrames: number
): ExtractedFrame[] {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("frame_") && f.endsWith(".jpg"))
    .sort();

  const frames: ExtractedFrame[] = [];
  for (let i = 0; i < files.length; i++) {
    const filePath = path.join(dir, files[i]);
    const data = fs.readFileSync(filePath).toString("base64");
    const timestamp =
      startTime + (files.length > 1 ? (i * rangeDuration) / (files.length - 1) : 0);
    frames.push({
      index: i,
      timestamp: Math.round(timestamp * 100) / 100,
      data,
    });
  }
  return frames;
}

/**
 * List saved frame files from a directory with their timestamps.
 */
function listSavedFrames(
  dir: string,
  startTime: number,
  rangeDuration: number
): SavedFrame[] {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("frame_") && f.endsWith(".jpg"))
    .sort();

  const frames: SavedFrame[] = [];
  for (let i = 0; i < files.length; i++) {
    const fp = path.join(dir, files[i]);
    const timestamp =
      startTime + (files.length > 1 ? (i * rangeDuration) / (files.length - 1) : 0);
    frames.push({
      index: i,
      timestamp: Math.round(timestamp * 100) / 100,
      filePath: fp,
    });
  }
  return frames;
}
