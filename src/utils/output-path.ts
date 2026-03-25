import * as path from "node:path";
import * as fs from "node:fs";

const SHELL_METACHARACTERS = /[;&|`$(){}!<>]/;

/**
 * Resolves an output file path.
 * If output_path is provided, validates it (parent dir must exist) and returns it.
 * Otherwise, generates a default path in the same directory as the input file.
 * defaultSuffix should include the extension, e.g. "_converted.mp4"
 */
export function resolveOutputPath(
  inputPath: string,
  outputPath: string | undefined,
  defaultSuffix: string
): string {
  if (outputPath != null) {
    const trimmed = outputPath.trim();
    if (!trimmed) throw new Error("output_path must not be empty");
    if (trimmed.length > 1000)
      throw new Error("output_path must be 1000 characters or fewer");
    if (SHELL_METACHARACTERS.test(trimmed)) {
      throw new Error(
        "output_path contains disallowed characters. " +
          "Paths must not include shell metacharacters like & | ; ` $ ( ) { } ! < >"
      );
    }
    const dir = path.dirname(trimmed);
    if (!fs.existsSync(dir)) {
      throw new Error(`Output directory does not exist: ${dir}`);
    }
    return trimmed;
  }

  const dir = path.dirname(inputPath);
  const ext = path.extname(inputPath);
  const base = path.basename(inputPath, ext);
  return path.join(dir, `${base}${defaultSuffix}`);
}

/**
 * Resolves an output directory.
 * If output_dir is provided, validates it exists and is a directory.
 * Otherwise returns the directory containing inputPath.
 */
export function resolveOutputDir(
  inputPath: string,
  outputDir: string | undefined
): string {
  if (outputDir != null) {
    const trimmed = outputDir.trim();
    if (!trimmed) throw new Error("output_dir must not be empty");
    if (SHELL_METACHARACTERS.test(trimmed)) {
      throw new Error("output_dir contains disallowed characters.");
    }
    if (!fs.existsSync(trimmed)) {
      throw new Error(`Output directory does not exist: ${trimmed}`);
    }
    const stat = fs.statSync(trimmed);
    if (!stat.isDirectory()) {
      throw new Error(`Not a directory: ${trimmed}`);
    }
    return trimmed;
  }
  return path.dirname(inputPath);
}
