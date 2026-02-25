# mcp-video-reader

An MCP server that extracts frames from video files using ffmpeg and returns them as viewable images. Claude can then see and reason about video content — no external API key required.

## Prerequisites

**ffmpeg** must be installed and available on your PATH.

- **Windows:** `winget install ffmpeg` or `choco install ffmpeg`
- **macOS:** `brew install ffmpeg`
- **Ubuntu/Debian:** `sudo apt install ffmpeg`

## Installation

### npx (no install)

```bash
npx mcp-video-reader
```

### npm global

```bash
npm install -g mcp-video-reader
```

### From GitHub directly

```bash
npx github:lawriec/mcp-video-reader
```

### Local dev

```bash
git clone https://github.com/lawriec/mcp-video-reader.git
cd mcp-video-reader
npm install
npm run build
```

## Configuration

### Claude Desktop

Add to your Claude Desktop config (`claude_desktop_config.json`):

**Via npx (recommended):**

```json
{
  "mcpServers": {
    "video-reader": {
      "command": "npx",
      "args": ["-y", "mcp-video-reader"]
    }
  }
}
```

**Via GitHub (before npm publish):**

```json
{
  "mcpServers": {
    "video-reader": {
      "command": "npx",
      "args": ["-y", "github:lawriec/mcp-video-reader"]
    }
  }
}
```

**Local build:**

```json
{
  "mcpServers": {
    "video-reader": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-video-reader/build/index.js"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add video-reader -- npx -y mcp-video-reader
```

## Tools

### `get_video_info`

Get metadata about a video file.

**Input:**
- `file_path` (string, required) — Absolute path to the video file

**Output:** Text with duration, resolution, fps, codecs, bitrate, file size.

### `extract_frames`

Extract evenly-spaced frames from a video file as JPEG images.

**Input:**
- `file_path` (string, required) — Absolute path to the video file
- `num_frames` (number, optional) — Number of frames to extract, 1-20 (default: 10)
- `start_time` (number, optional) — Start time in seconds (default: beginning)
- `end_time` (number, optional) — End time in seconds (default: end of video)

**Output:** Text summary + base64 JPEG images of each frame.

### `extract_frame_at_timestamp`

Extract a single frame at a specific timestamp.

**Input:**
- `file_path` (string, required) — Absolute path to the video file
- `timestamp` (number, required) — Timestamp in seconds

**Output:** Text label + single base64 JPEG image.

## Environment Variables

- `FFMPEG_PATH` — Override path to the ffmpeg executable
- `FFPROBE_PATH` — Override path to the ffprobe executable

## License

MIT
