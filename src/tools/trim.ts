import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { runFfmpeg } from "../utils/ffmpeg-runner.js";
import {
  validateFilePath,
  validateOutputPath,
  validateTimestamp,
} from "../utils/validators.js";

const ALLOWED_FORMATS = ["mp4", "mkv", "webm", "avi", "mov"];

export async function handleTrimVideo(args: {
  file_path: string;
  start_time: number;
  end_time: number;
  output_path?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);
    const start = validateTimestamp(args.start_time, "start_time");
    const end = validateTimestamp(args.end_time, "end_time");

    if (start >= end) {
      throw new Error(
        `start_time (${start}) must be less than end_time (${end})`
      );
    }

    const ext = path.extname(filePath);
    const defaultOut = path.join(
      path.dirname(filePath),
      `${path.basename(filePath, ext)}_trimmed${ext}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    await runFfmpeg([
      "-i", filePath,
      "-ss", String(start),
      "-to", String(end),
      "-c", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Trimmed ${filePath} (${start}s – ${end}s)\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function handleConcatVideos(args: {
  file_paths: string[];
  output_path?: string;
  output_format?: string;
}): Promise<CallToolResult> {
  let listFile: string | null = null;
  try {
    if (!Array.isArray(args.file_paths) || args.file_paths.length < 2) {
      throw new Error("file_paths must be an array of at least 2 file paths");
    }

    const validatedPaths = args.file_paths.map((p, i) => {
      try {
        return validateFilePath(p);
      } catch (e) {
        throw new Error(
          `file_paths[${i}]: ${e instanceof Error ? e.message : String(e)}`
        );
      }
    });

    const fmt = (args.output_format ?? "").toLowerCase() ||
      path.extname(validatedPaths[0]).slice(1) ||
      "mp4";
    if (!ALLOWED_FORMATS.includes(fmt)) {
      throw new Error(`output_format must be one of: ${ALLOWED_FORMATS.join(", ")}`);
    }

    const first = validatedPaths[0];
    const defaultOut = path.join(
      path.dirname(first),
      `${path.basename(first, path.extname(first))}_concat.${fmt}`
    );
    const outputPath = args.output_path
      ? validateOutputPath(args.output_path)
      : defaultOut;

    // Build concat list file in temp dir (ffmpeg concat demuxer format)
    listFile = path.join(
      os.tmpdir(),
      `mcp-concat-${crypto.randomUUID()}.txt`
    );
    const listContent = validatedPaths
      .map((p) => `file '${p.replace(/\\/g, "/")}'`)
      .join("\n");
    fs.writeFileSync(listFile, listContent, "utf8");

    await runFfmpeg([
      "-f", "concat",
      "-safe", "0",
      "-i", listFile,
      "-c", "copy",
      "-y",
      outputPath,
    ]);

    return {
      content: [
        {
          type: "text",
          text: `Concatenated ${validatedPaths.length} files\n→ ${outputPath}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  } finally {
    if (listFile) {
      try {
        fs.unlinkSync(listFile);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export async function handleSplitVideo(args: {
  file_path: string;
  segment_duration: number;
  output_dir?: string;
  output_format?: string;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);

    if (!Number.isFinite(args.segment_duration) || args.segment_duration <= 0) {
      throw new Error("segment_duration must be a positive number (seconds)");
    }

    const fmt = (args.output_format ?? "").toLowerCase() ||
      path.extname(filePath).slice(1) ||
      "mp4";
    if (!ALLOWED_FORMATS.includes(fmt)) {
      throw new Error(`output_format must be one of: ${ALLOWED_FORMATS.join(", ")}`);
    }

    const outputDir = args.output_dir ?? path.dirname(filePath);
    if (!fs.existsSync(outputDir)) {
      throw new Error(`Output directory does not exist: ${outputDir}`);
    }
    if (!fs.statSync(outputDir).isDirectory()) {
      throw new Error(`Not a directory: ${outputDir}`);
    }

    const baseName = path.basename(filePath, path.extname(filePath));
    const outputPattern = path.join(outputDir, `${baseName}_part_%03d.${fmt}`);

    await runFfmpeg([
      "-i", filePath,
      "-f", "segment",
      "-segment_time", String(args.segment_duration),
      "-reset_timestamps", "1",
      "-c", "copy",
      "-y",
      outputPattern,
    ]);

    const created = fs
      .readdirSync(outputDir)
      .filter(
        (f) => f.startsWith(`${baseName}_part_`) && f.endsWith(`.${fmt}`)
      )
      .sort()
      .map((f) => path.join(outputDir, f));

    const fileList = created.length > 0
      ? created.join("\n")
      : `(files matching pattern: ${outputPattern})`;

    return {
      content: [
        {
          type: "text",
          text: `Split ${filePath} into ${created.length || "multiple"} segments:\n${fileList}`,
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}
