import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { join } from "node:path";

const execFileAsync = promisify(execFile);

const FFPROBE_TIMEOUT_MS = 30_000;
const FFMPEG_TIMEOUT_MS = 120_000;

const IS_WINDOWS = process.platform === "win32";

let resolvedFfmpeg: string | null = null;
let resolvedFfprobe: string | null = null;

async function resolveExecutable(name: "ffmpeg" | "ffprobe"): Promise<string> {
  const envVar = name === "ffmpeg" ? "FFMPEG_PATH" : "FFPROBE_PATH";
  const envPath = process.env[envVar];

  // Check env var first
  if (envPath && existsSync(envPath)) {
    return envPath;
  }

  if (!IS_WINDOWS) {
    return name;
  }

  // Windows: try .exe directly (never use shell: true to prevent injection)
  const exeName = `${name}.exe`;
  try {
    await execFileAsync(exeName, ["-version"], { timeout: 5_000 });
    return exeName;
  } catch {
    // Not on PATH as .exe
  }

  // Check common Windows install locations
  const commonPaths = [
    join("C:", "ffmpeg", "bin", exeName),
    join("C:", "Program Files", "ffmpeg", "bin", exeName),
    join("C:", "Program Files (x86)", "ffmpeg", "bin", exeName),
    join(process.env.USERPROFILE || "", "scoop", "shims", exeName),
    join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", exeName),
  ];

  for (const candidate of commonPaths) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not find ${name} executable.\n` +
      "Install ffmpeg:\n" +
      "  Windows:  winget install ffmpeg  OR  choco install ffmpeg\n" +
      "  macOS:    brew install ffmpeg\n" +
      "  Ubuntu:   sudo apt install ffmpeg\n" +
      `\nOr set ${envVar} environment variable to the ${name} executable path.`
  );
}

async function getFFmpeg(): Promise<string> {
  if (!resolvedFfmpeg) {
    resolvedFfmpeg = await resolveExecutable("ffmpeg");
  }
  return resolvedFfmpeg;
}

async function getFFprobe(): Promise<string> {
  if (!resolvedFfprobe) {
    resolvedFfprobe = await resolveExecutable("ffprobe");
  }
  return resolvedFfprobe;
}

export interface RunResult {
  stdout: string;
  stderr: string;
}

/**
 * Check whether ffmpeg and ffprobe are available.
 * Returns the version string if found, throws otherwise.
 */
export async function checkFfmpegAvailable(): Promise<string> {
  const command = await getFFmpeg();
  const { stdout } = await execFileAsync(command, ["-version"], {
    timeout: 10_000,
  });
  // Also warm up ffprobe resolution
  await getFFprobe();
  return stdout.split("\n")[0].trim();
}

/**
 * Run ffprobe with the given arguments.
 */
export async function runFfprobe(args: string[]): Promise<RunResult> {
  const command = await getFFprobe();

  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      timeout: FFPROBE_TIMEOUT_MS,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { stdout, stderr };
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "killed" in error &&
      (error as { killed: boolean }).killed
    ) {
      throw new Error(
        `ffprobe timed out after ${FFPROBE_TIMEOUT_MS / 1000} seconds.`
      );
    }
    const execError = error as {
      stderr?: string;
      message?: string;
    };
    const msg = execError.stderr || execError.message || String(error);
    throw new Error(`ffprobe failed: ${msg}`);
  }
}

/**
 * Run ffmpeg with the given arguments.
 * Pass a custom timeoutMs for long-running operations like transcoding.
 */
export async function runFfmpeg(args: string[], timeoutMs = FFMPEG_TIMEOUT_MS): Promise<RunResult> {
  const command = await getFFmpeg();

  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { stdout, stderr };
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "killed" in error &&
      (error as { killed: boolean }).killed
    ) {
      throw new Error(
        `ffmpeg timed out after ${timeoutMs / 1000} seconds.`
      );
    }
    const execError = error as {
      stderr?: string;
      stdout?: string;
      message?: string;
    };
    const msg = execError.stderr || execError.message || String(error);
    throw new Error(`ffmpeg failed: ${msg}`);
  }
}
