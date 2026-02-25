#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import {
  handleGetVideoInfo,
  handleExtractFrames,
  handleExtractFrameAt,
} from "./tools/index.js";

const server = new Server(
  { name: "video-reader", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "get_video_info",
      description:
        "Get metadata about a video file: duration, resolution, fps, codecs, bitrate, file size.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the video file",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "extract_frames",
      description:
        "Extract evenly-spaced frames from a video file as JPEG images. " +
        "Returns the frames as base64 images that can be viewed directly. " +
        "Useful for understanding what happens in a video over time.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the video file",
          },
          num_frames: {
            type: "number",
            description:
              "Number of frames to extract (1-20, default 10). Frames are evenly spaced across the time range.",
          },
          start_time: {
            type: "number",
            description:
              "Start time in seconds (default: beginning of video)",
          },
          end_time: {
            type: "number",
            description: "End time in seconds (default: end of video)",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "extract_frame_at_timestamp",
      description:
        "Extract a single frame at a specific timestamp from a video file. " +
        "Returns the frame as a base64 JPEG image.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the video file",
          },
          timestamp: {
            type: "number",
            description: "Timestamp in seconds to extract the frame from",
          },
        },
        required: ["file_path", "timestamp"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case "get_video_info":
      return handleGetVideoInfo(args as { file_path: string });
    case "extract_frames":
      return handleExtractFrames(
        args as {
          file_path: string;
          num_frames?: number;
          start_time?: number;
          end_time?: number;
        }
      );
    case "extract_frame_at_timestamp":
      return handleExtractFrameAt(
        args as { file_path: string; timestamp: number }
      );
    default:
      throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("video-reader MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
