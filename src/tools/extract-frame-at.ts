import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { extractFrameAt } from "../utils/frame-extractor.js";
import { validateFilePath, validateTimestamp } from "../utils/validators.js";

export async function handleExtractFrameAt(args: {
  file_path: string;
  timestamp: number;
}): Promise<CallToolResult> {
  try {
    const filePath = validateFilePath(args.file_path);
    const timestamp = validateTimestamp(args.timestamp);

    const frame = await extractFrameAt(filePath, timestamp);

    return {
      content: [
        {
          type: "text",
          text: `Frame extracted at ${timestamp}s from ${filePath}`,
        },
        {
          type: "image",
          data: frame.data,
          mimeType: "image/jpeg",
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: msg }],
      isError: true,
    };
  }
}
