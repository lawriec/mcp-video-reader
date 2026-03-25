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
  handleConvertVideo,
  handleTrimVideo,
  handleConcatVideos,
  handleSplitVideo,
  handleExtractAudio,
  handleStripAudio,
  handleAdjustVolume,
  handleResizeVideo,
  handleCropVideo,
  handleRotateVideo,
  handleAdjustVideo,
  handleAddTextOverlay,
  handleChangeSpeed,
  handleGenerateThumbnailGrid,
  handleExtractSubtitles,
  handleEmbedSubtitles,
  handleBurnSubtitles,
} from "./tools/index.js";

const server = new Server(
  { name: "video-reader", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // ─── Inspection ───────────────────────────────────────────────────────────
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
          output_dir: {
            type: "string",
            description:
              "If provided, save frames as JPEG files to this directory instead of " +
              "returning base64 images. Returns file paths and timestamps as text. " +
              "Useful for batch processing where you don't want images in the response.",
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

    // ─── Convert ──────────────────────────────────────────────────────────────
    {
      name: "convert_video",
      description:
        "Convert a video to a different container format and/or codec. " +
        "Supports format changes (mp4, mkv, webm, avi, mov) and codec changes " +
        "(h264, h265, vp9, av1). Quality can be controlled via CRF or target bitrate.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          output_format: {
            type: "string",
            description:
              "Output container format: mp4, mkv, webm, avi, or mov",
          },
          codec: {
            type: "string",
            description:
              "Video codec: h264, h265, vp9, av1, or copy (re-container without re-encode)",
          },
          crf: {
            type: "number",
            description:
              "Constant Rate Factor for quality (0-63; lower = better quality, larger file). " +
              "Typical values: 18-28 for h264/h265, 28-40 for vp9.",
          },
          bitrate: {
            type: "string",
            description:
              "Target video bitrate (e.g. '2000k', '5M'). Cannot be used together with crf.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory as input with '_converted' suffix.",
          },
        },
        required: ["file_path", "output_format"],
      },
    },

    // ─── Trim / Concat / Split ────────────────────────────────────────────────
    {
      name: "trim_video",
      description:
        "Cut a clip from a video by specifying start and end times. " +
        "The output is re-muxed (not re-encoded) so it is fast and lossless.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          start_time: {
            type: "number",
            description: "Start time in seconds",
          },
          end_time: {
            type: "number",
            description: "End time in seconds",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_trimmed' suffix.",
          },
        },
        required: ["file_path", "start_time", "end_time"],
      },
    },
    {
      name: "concat_videos",
      description:
        "Join multiple video files into a single file in the order provided. " +
        "Files are concatenated without re-encoding (lossless, very fast). " +
        "All input files must have the same codec and resolution.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_paths: {
            type: "array",
            items: { type: "string" },
            description:
              "Ordered list of absolute paths to input video files (minimum 2)",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory as the first file with '_concat' suffix.",
          },
          output_format: {
            type: "string",
            description:
              "Output format: mp4, mkv, webm, avi, or mov. Defaults to the format of the first input file.",
          },
        },
        required: ["file_paths"],
      },
    },
    {
      name: "split_video",
      description:
        "Split a video into equal-duration segments. Segments are created without " +
        "re-encoding (lossless). Output files are named with a _part_NNN suffix.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          segment_duration: {
            type: "number",
            description:
              "Duration of each segment in seconds (e.g. 60 for one-minute segments)",
          },
          output_dir: {
            type: "string",
            description:
              "Directory to write segments to. Defaults to same directory as input file.",
          },
          output_format: {
            type: "string",
            description:
              "Output format for segments: mp4, mkv, webm, avi, or mov. Defaults to same format as input.",
          },
        },
        required: ["file_path", "segment_duration"],
      },
    },

    // ─── Audio ────────────────────────────────────────────────────────────────
    {
      name: "extract_audio",
      description:
        "Extract the audio track from a video file and save it as a standalone audio file.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          output_format: {
            type: "string",
            description:
              "Audio format: mp3, aac, flac, wav, or ogg. Defaults to mp3.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output audio file. Defaults to same directory with '_audio' suffix.",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "strip_audio",
      description:
        "Remove the audio track from a video file, producing a silent video. " +
        "The video stream is copied without re-encoding.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_noaudio' suffix.",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "adjust_volume",
      description:
        "Change the audio volume of a video. The video stream is copied without re-encoding.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          volume: {
            type: "number",
            description:
              "Volume multiplier: 1.0 = original, 2.0 = double, 0.5 = half. Must be >= 0.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_volume' suffix.",
          },
        },
        required: ["file_path", "volume"],
      },
    },

    // ─── Filters ──────────────────────────────────────────────────────────────
    {
      name: "resize_video",
      description:
        "Resize a video to new dimensions. Provide width, height, or both. " +
        "Omitted dimension is computed automatically to preserve aspect ratio.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          width: {
            type: "number",
            description:
              "Output width in pixels. Omit to scale proportionally from height.",
          },
          height: {
            type: "number",
            description:
              "Output height in pixels. Omit to scale proportionally from width.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_resized' suffix.",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "crop_video",
      description:
        "Crop a video to a rectangular region defined by width, height, and top-left corner (x, y).",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          width: {
            type: "number",
            description: "Width of the crop region in pixels",
          },
          height: {
            type: "number",
            description: "Height of the crop region in pixels",
          },
          x: {
            type: "number",
            description:
              "X offset of the top-left corner of the crop region (default 0)",
          },
          y: {
            type: "number",
            description:
              "Y offset of the top-left corner of the crop region (default 0)",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_cropped' suffix.",
          },
        },
        required: ["file_path", "width", "height"],
      },
    },
    {
      name: "rotate_video",
      description: "Rotate a video 90, 180, or 270 degrees clockwise.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          rotation: {
            type: "number",
            description: "Degrees to rotate clockwise: 90, 180, or 270",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_rotatedN' suffix.",
          },
        },
        required: ["file_path", "rotation"],
      },
    },
    {
      name: "adjust_video",
      description:
        "Adjust brightness, contrast, and/or saturation of a video using the ffmpeg eq filter.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          brightness: {
            type: "number",
            description:
              "Brightness adjustment: -1.0 (black) to 1.0 (white). Default 0 (no change).",
          },
          contrast: {
            type: "number",
            description:
              "Contrast multiplier: -1000 to 1000. Default 1 (no change).",
          },
          saturation: {
            type: "number",
            description:
              "Saturation multiplier: 0 (grayscale) to 3.0. Default 1 (no change).",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_adjusted' suffix.",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "add_text_overlay",
      description:
        "Burn a text string onto every frame of a video using the ffmpeg drawtext filter.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          text: {
            type: "string",
            description: "Text to overlay on the video (max 500 characters)",
          },
          x: {
            type: "number",
            description: "X position of the text (pixels from left, default 10)",
          },
          y: {
            type: "number",
            description: "Y position of the text (pixels from top, default 10)",
          },
          font_size: {
            type: "number",
            description: "Font size in pixels (default 24)",
          },
          color: {
            type: "string",
            description:
              "Font color as a name (e.g. 'white', 'red') or hex (e.g. '#FF0000'). Default 'white'.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_text' suffix.",
          },
        },
        required: ["file_path", "text"],
      },
    },
    {
      name: "change_speed",
      description:
        "Speed up or slow down a video. Both video and audio are adjusted to match. " +
        "Values > 1 speed up; values < 1 slow down.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          speed: {
            type: "number",
            description:
              "Speed multiplier: 2.0 = twice as fast, 0.5 = half speed. Range: 0.01–100.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_Nx' suffix.",
          },
        },
        required: ["file_path", "speed"],
      },
    },
    {
      name: "generate_thumbnail_grid",
      description:
        "Generate a contact-sheet image (JPEG) with evenly-spaced thumbnail frames " +
        "arranged in a grid. Useful for getting a quick visual overview of a video.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          columns: {
            type: "number",
            description: "Number of thumbnail columns (1–20, default 4)",
          },
          rows: {
            type: "number",
            description: "Number of thumbnail rows (1–20, default 3)",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output JPEG file. Defaults to same directory with '_grid.jpg' suffix.",
          },
        },
        required: ["file_path"],
      },
    },

    // ─── Subtitles ────────────────────────────────────────────────────────────
    {
      name: "extract_subtitles",
      description:
        "Extract a subtitle track from a video file and save it as a standalone subtitle file.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          stream_index: {
            type: "number",
            description:
              "Zero-based index of the subtitle stream to extract (default 0 = first subtitle track)",
          },
          output_format: {
            type: "string",
            description: "Subtitle format: srt, vtt, or ass. Defaults to srt.",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output subtitle file. Defaults to same directory with '_subtitles' suffix.",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "embed_subtitles",
      description:
        "Embed a subtitle file as a soft subtitle track inside a video container " +
        "(the subtitles are selectable but not burned into the video frames). " +
        "Supports mp4, mkv, and mov output.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          subtitle_path: {
            type: "string",
            description: "Absolute path to the subtitle file (.srt, .vtt, or .ass)",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_subtitled' suffix.",
          },
          output_format: {
            type: "string",
            description:
              "Output container format: mp4, mkv, or mov. Defaults to same format as input.",
          },
        },
        required: ["file_path", "subtitle_path"],
      },
    },
    {
      name: "burn_subtitles",
      description:
        "Permanently burn (hard-code) subtitles into the video frames. The resulting video " +
        "always shows the subtitles regardless of player settings. Requires re-encoding.",
      inputSchema: {
        type: "object" as const,
        properties: {
          file_path: {
            type: "string",
            description: "Absolute path to the input video file",
          },
          subtitle_path: {
            type: "string",
            description: "Absolute path to the subtitle file (.srt, .vtt, or .ass)",
          },
          output_path: {
            type: "string",
            description:
              "Absolute path for the output file. Defaults to same directory with '_burned' suffix.",
          },
        },
        required: ["file_path", "subtitle_path"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    // Inspection
    case "get_video_info":
      return handleGetVideoInfo(args as { file_path: string });
    case "extract_frames":
      return handleExtractFrames(
        args as {
          file_path: string;
          num_frames?: number;
          start_time?: number;
          end_time?: number;
          output_dir?: string;
        }
      );
    case "extract_frame_at_timestamp":
      return handleExtractFrameAt(
        args as { file_path: string; timestamp: number }
      );

    // Convert
    case "convert_video":
      return handleConvertVideo(
        args as {
          file_path: string;
          output_format: string;
          codec?: string;
          crf?: number;
          bitrate?: string;
          output_path?: string;
        }
      );

    // Trim / Concat / Split
    case "trim_video":
      return handleTrimVideo(
        args as {
          file_path: string;
          start_time: number;
          end_time: number;
          output_path?: string;
        }
      );
    case "concat_videos":
      return handleConcatVideos(
        args as {
          file_paths: string[];
          output_path?: string;
          output_format?: string;
        }
      );
    case "split_video":
      return handleSplitVideo(
        args as {
          file_path: string;
          segment_duration: number;
          output_dir?: string;
          output_format?: string;
        }
      );

    // Audio
    case "extract_audio":
      return handleExtractAudio(
        args as {
          file_path: string;
          output_format?: string;
          output_path?: string;
        }
      );
    case "strip_audio":
      return handleStripAudio(
        args as { file_path: string; output_path?: string }
      );
    case "adjust_volume":
      return handleAdjustVolume(
        args as { file_path: string; volume: number; output_path?: string }
      );

    // Filters
    case "resize_video":
      return handleResizeVideo(
        args as {
          file_path: string;
          width?: number;
          height?: number;
          output_path?: string;
        }
      );
    case "crop_video":
      return handleCropVideo(
        args as {
          file_path: string;
          width: number;
          height: number;
          x?: number;
          y?: number;
          output_path?: string;
        }
      );
    case "rotate_video":
      return handleRotateVideo(
        args as { file_path: string; rotation: number; output_path?: string }
      );
    case "adjust_video":
      return handleAdjustVideo(
        args as {
          file_path: string;
          brightness?: number;
          contrast?: number;
          saturation?: number;
          output_path?: string;
        }
      );
    case "add_text_overlay":
      return handleAddTextOverlay(
        args as {
          file_path: string;
          text: string;
          x?: number;
          y?: number;
          font_size?: number;
          color?: string;
          output_path?: string;
        }
      );
    case "change_speed":
      return handleChangeSpeed(
        args as { file_path: string; speed: number; output_path?: string }
      );
    case "generate_thumbnail_grid":
      return handleGenerateThumbnailGrid(
        args as {
          file_path: string;
          columns?: number;
          rows?: number;
          output_path?: string;
        }
      );

    // Subtitles
    case "extract_subtitles":
      return handleExtractSubtitles(
        args as {
          file_path: string;
          stream_index?: number;
          output_format?: string;
          output_path?: string;
        }
      );
    case "embed_subtitles":
      return handleEmbedSubtitles(
        args as {
          file_path: string;
          subtitle_path: string;
          output_path?: string;
          output_format?: string;
        }
      );
    case "burn_subtitles":
      return handleBurnSubtitles(
        args as {
          file_path: string;
          subtitle_path: string;
          output_path?: string;
        }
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
