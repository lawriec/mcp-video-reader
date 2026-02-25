import * as fs from "node:fs";

/**
 * Validates a file path exists and is a file.
 */
/**
 * Characters that could enable command injection if a shell is ever involved.
 * Rejected as defense-in-depth even though we never use shell: true.
 */
const SHELL_METACHARACTERS = /[;&|`$(){}!<>]/;

export function validateFilePath(filePath: string): string {
  const trimmed = filePath.trim();
  if (!trimmed) {
    throw new Error("file_path must not be empty");
  }
  if (trimmed.length > 1000) {
    throw new Error("file_path must be 1000 characters or fewer");
  }
  if (SHELL_METACHARACTERS.test(trimmed)) {
    throw new Error(
      "file_path contains disallowed characters. " +
        "Paths must not include shell metacharacters like & | ; ` $ ( ) { } ! < >"
    );
  }
  if (!fs.existsSync(trimmed)) {
    throw new Error(`File not found: ${trimmed}`);
  }
  const stat = fs.statSync(trimmed);
  if (!stat.isFile()) {
    throw new Error(`Not a file: ${trimmed}`);
  }
  return trimmed;
}

/**
 * Validates num_frames is an integer between 1 and 20.
 * Returns the default (10) if undefined.
 */
export function validateNumFrames(numFrames?: number): number {
  if (numFrames === undefined || numFrames === null) {
    return 10;
  }
  if (!Number.isInteger(numFrames) || numFrames < 1 || numFrames > 20) {
    throw new Error("num_frames must be an integer between 1 and 20");
  }
  return numFrames;
}

/**
 * Validates a timestamp is a finite number >= 0.
 */
export function validateTimestamp(timestamp: number, label = "timestamp"): number {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
    throw new Error(`${label} must be a finite number`);
  }
  if (timestamp < 0) {
    throw new Error(`${label} must be >= 0`);
  }
  return timestamp;
}

/**
 * Validates a time range (start_time, end_time) against the video duration.
 */
export function validateTimeRange(
  startTime: number | undefined,
  endTime: number | undefined,
  duration: number
): { start: number; end: number } {
  const start = startTime !== undefined ? validateTimestamp(startTime, "start_time") : 0;
  const end = endTime !== undefined ? validateTimestamp(endTime, "end_time") : duration;

  if (start >= end) {
    throw new Error(`start_time (${start}) must be less than end_time (${end})`);
  }
  if (start > duration) {
    throw new Error(
      `start_time (${start}) exceeds video duration (${duration}s)`
    );
  }
  return { start, end: Math.min(end, duration) };
}
