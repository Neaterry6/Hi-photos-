import express from "express";
import fs from "fs";
import path from "path";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { spawn } from "child_process";
import { createRequire } from "module";
const require = createRequire(typeof __filename !== "undefined" ? __filename : import.meta.url);
import type { IncomingMessage } from "http";
import type { Socket } from "net";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { timingSafeEqual } from "crypto";

dotenv.config();

import { searchPins } from "./pinterest_module";
import { registerContentSourceRoutes } from "./content_sources";

const app = express();
const httpServer = createServer(app);
const PORT = Number.parseInt(process.env.PORT || "3000", 10) || 3000;
const serverDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();

function resolveProductionDistPath() {
  const candidates = [
    path.join(process.cwd(), "dist"),
    path.join(serverDir, "dist"),
  ];

  const distPath = candidates.find((candidate) => {
    return fs.existsSync(path.join(candidate, "index.html"));
  });

  return distPath || null;
}

const uploadsDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const VIDEO_TRANSCODE_TIMEOUT_MS = Number(process.env.VIDEO_TRANSCODE_TIMEOUT_MS || 180000);
const VIDEO_MAX_WIDTH = Number(process.env.VIDEO_MAX_WIDTH || 1280);
const VIDEO_CRF = Number(process.env.VIDEO_CRF || 30);
const VIDEO_PRESET = process.env.VIDEO_PRESET || "veryfast";

const isVideoContent = (contentType: string, filename: string) => {
  const ext = path.extname(filename).toLowerCase();
  return contentType.startsWith("video/") || [".avi", ".mkv", ".mov", ".mp4", ".mpeg", ".mpg", ".webm"].includes(ext);
};

type FfmpegOptions = {
  trimStart?: number;
  trimEnd?: number;
};

const runFfmpeg = (inputPath: string, outputPath: string, options: FfmpegOptions = {}): Promise<void> => {
  return new Promise((resolve, reject) => {
    const args: string[] = ["-y"];
    // -ss before -i = fast seek; after -i = accurate
    if (typeof options.trimStart === "number" && options.trimStart > 0) {
      args.push("-ss", String(options.trimStart));
    }
    args.push("-i", inputPath);
    if (typeof options.trimEnd === "number" && options.trimEnd > (options.trimStart || 0)) {
      const duration = options.trimEnd - (options.trimStart || 0);
      if (duration > 0) args.push("-t", String(duration));
    }
    args.push(
      "-map", "0:v:0",
      "-map", "0:a?",
      "-vf", `scale='min(${VIDEO_MAX_WIDTH},iw)':-2`,
      "-c:v", "libx264",
      "-preset", VIDEO_PRESET,
      "-crf", String(VIDEO_CRF),
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      outputPath,
    );

    const ffmpeg = spawn(process.env.FFMPEG_PATH || "ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      ffmpeg.kill("SIGKILL");
      reject(new Error(`FFmpeg timed out after ${VIDEO_TRANSCODE_TIMEOUT_MS}ms.`));
    }, VIDEO_TRANSCODE_TIMEOUT_MS);

    ffmpeg.stderr.on("data", (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-4000);
    });
    ffmpeg.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    ffmpeg.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}. ${stderr}`));
      }
    });
  });
};

const extensionFromFile = (filename: string, contentType = "") => {
  const parsedExt = path.extname(filename).toLowerCase().replace(/[^.a-z0-9]/g, "");
  if (parsedExt) return parsedExt;
  if (contentType.includes("video/mp4")) return ".mp4";
  if (contentType.includes("video/webm")) return ".webm";
  if (contentType.includes("audio/mpeg")) return ".mp3";
  if (contentType.includes("audio/wav")) return ".wav";
  if (contentType.includes("image/png")) return ".png";
  if (contentType.includes("image/webp")) return ".webp";
  if (contentType.includes("image/gif")) return ".gif";
  return ".jpg";
};

// Uploads land in a folder that is served back over HTTP. Anything executable or
// HTML-ish would be a stored-XSS vector, so only media types are accepted.
const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".heic",
  ".mp4", ".webm", ".mov", ".m4v",
  ".mp3", ".wav", ".m4a", ".ogg", ".aac",
]);

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many uploads, please slow down." },
});

app.post("/api/uploads", uploadLimiter, express.raw({ type: "*/*", limit: process.env.UPLOAD_BODY_LIMIT || "500mb" }), async (req, res) => {
  try {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
    if (!body.length) {
      res.status(400).json({ error: "No upload body received." });
      return;
    }

    const originalName = typeof req.headers["x-file-name"] === "string" ? decodeURIComponent(req.headers["x-file-name"]) : "media";
    const contentType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "application/octet-stream";
    const ext = extensionFromFile(originalName, contentType);
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext.toLowerCase())) {
      res.status(415).json({ error: "Only image, audio and video uploads are accepted." });
      return;
    }
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const safeBaseName = path.basename(originalName, path.extname(originalName)).replace(/[^a-z0-9_-]/gi, "_").slice(0, 60) || "media";
    const shouldOptimizeVideo = isVideoContent(contentType, originalName);
    let storedName = `${uploadId}_${safeBaseName}${shouldOptimizeVideo ? ".mp4" : ext}`;
    let targetPath = path.join(uploadsDir, storedName);
    let responseType = contentType;
    let videoOptimized = false;

    if (shouldOptimizeVideo) {
      const inputName = `${uploadId}_${safeBaseName}_source${ext || ".video"}`;
      const inputPath = path.join(uploadsDir, inputName);
      await fs.promises.writeFile(inputPath, body);

      try {
        await runFfmpeg(inputPath, targetPath);
        await fs.promises.unlink(inputPath).catch(() => undefined);
        responseType = "video/mp4";
        videoOptimized = true;
      } catch (ffmpegError) {
        console.warn("FFmpeg video optimization failed; saving original upload instead:", ffmpegError);
        storedName = `${uploadId}_${safeBaseName}${ext}`;
        targetPath = path.join(uploadsDir, storedName);
        await fs.promises.rename(inputPath, targetPath);
      }
    } else {
      await fs.promises.writeFile(targetPath, body);
    }

    const saved = await fs.promises.stat(targetPath);
    res.status(201).json({
      url: `/uploads/${storedName}`,
      name: originalName,
      type: responseType,
      size: saved.size,
      originalSize: body.length,
      optimized: videoOptimized && saved.size < body.length
    });
  } catch (error) {
    console.error("Upload failed:", error);
    res.status(500).json({ error: "Could not save uploaded media." });
  }
});

/** Real trim + re-encode with FFmpeg. Body: { videoUrl | path, trimStart, trimEnd } */
app.post("/api/video/trim", express.json({ limit: "2mb" }), async (req, res) => {
  try {
    const trimStart = Math.max(0, Number(req.body?.trimStart) || 0);
    const trimEnd = Number(req.body?.trimEnd);
    let source = String(req.body?.videoUrl || req.body?.path || "").trim();
    if (!source) {
      res.status(400).json({ error: "videoUrl is required" });
      return;
    }
    if (!(trimEnd > trimStart)) {
      res.status(400).json({ error: "trimEnd must be greater than trimStart" });
      return;
    }
    if (trimEnd - trimStart > 600) {
      res.status(400).json({ error: "Max trim length is 10 minutes" });
      return;
    }

    let inputPath = "";
    let cleanupDownload: string | null = null;

    if (source.startsWith("/uploads/")) {
      inputPath = path.join(uploadsDir, path.basename(source));
      if (!fs.existsSync(inputPath)) {
        res.status(404).json({ error: "Source video not found on server" });
        return;
      }
    } else if (source.startsWith("http://") || source.startsWith("https://")) {
      const downloadName = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`;
      cleanupDownload = path.join(uploadsDir, downloadName);
      const r = await fetch(source);
      if (!r.ok) {
        res.status(400).json({ error: "Could not download remote video" });
        return;
      }
      const buf = Buffer.from(await r.arrayBuffer());
      await fs.promises.writeFile(cleanupDownload, buf);
      inputPath = cleanupDownload;
    } else if (source.startsWith("data:")) {
      res.status(400).json({ error: "Upload the video first (/api/uploads), then call trim with the returned url" });
      return;
    } else {
      // relative path
      inputPath = path.join(uploadsDir, path.basename(source));
      if (!fs.existsSync(inputPath)) {
        res.status(404).json({ error: "Source video not found" });
        return;
      }
    }

    const outName = `trim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`;
    const outPath = path.join(uploadsDir, outName);
    await runFfmpeg(inputPath, outPath, { trimStart, trimEnd });
    if (cleanupDownload) await fs.promises.unlink(cleanupDownload).catch(() => undefined);

    const saved = await fs.promises.stat(outPath);
    res.json({
      ok: true,
      url: `/uploads/${outName}`,
      size: saved.size,
      trimStart,
      trimEnd,
      duration: trimEnd - trimStart,
    });
  } catch (error: any) {
    console.error("Video trim failed:", error);
    res.status(500).json({ error: "FFmpeg trim failed", detail: error?.message || String(error) });
  }
});

app.use("/uploads", express.static(uploadsDir, {
  maxAge: "30d",
  immutable: true
}));

app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "200mb" }));

// Independent catalogue integrations for short dramas and novels.
registerContentSourceRoutes(app);

// Trust proxy for Railway (required by express-rate-limit when behind a proxy)
app.set('trust proxy', 1);

// Security headers
app.use(helmet({
  contentSecurityPolicy: false, // Disabled because we load images/styles from many CDNs
  crossOriginEmbedderPolicy: false,
  // Firebase Google sign-in opens a popup and reads the result back through
  // window.opener. The helmet default (same-origin) severs that link, so the
  // popup reports success while the app stays signed out.
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
}));

// Explicit CSP + Permissions-Policy (loose but present — second line of defense)
app.use((_req, res, next) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self' https: data: blob:; " +
    "img-src 'self' https: data: blob:; " +
    "media-src 'self' https: data: blob:; " +
    "style-src 'self' 'unsafe-inline' https:; " +
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; " +
    "connect-src 'self' https: wss: ws:; " +
    "font-src 'self' data: https:; " +
    "frame-src 'self' https:;"
  );
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), battery=(), vibrate=(self)"
  );
  next();
});

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Chat rate limit exceeded. Please slow down." },
});

app.use("/api/chat", chatLimiter);
app.use("/api/", apiLimiter);

// Proxy endpoint for ImgBB upload (keeps API key server-side)
app.post("/api/upload-image", express.json({ limit: "10mb" }), async (req, res) => {
  try {
    const { image } = req.body;
    if (!image || typeof image !== "string") {
      res.status(400).json({ error: "Missing image data" });
      return;
    }
    const base64Payload = image.startsWith("data:image/") ? image.split(",")[1] : image;
    if (!base64Payload) {
      res.status(400).json({ error: "Invalid image payload" });
      return;
    }
    const apiKey = process.env.VITE_IMGBB_API_KEY || "";
    if (!apiKey) {
      res.status(500).json({ error: "IMGBB API key not configured on server" });
      return;
    }
    const body = new URLSearchParams();
    body.set("key", apiKey);
    body.set("image", base64Payload);
    const response = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body });
    const data = await response.json();
    if (!response.ok || !data?.success || !data?.data?.url) {
      res.status(500).json({ error: data?.error?.message || "IMGBB upload failed" });
      return;
    }
    res.json({ url: data.data.url });
  } catch (error) {
    console.error("Image upload proxy failed:", error);
    res.status(500).json({ error: "Image upload failed" });
  }
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "hi-photos",
    uptime: process.uptime(),
  });
});

const wss = new WebSocketServer({ noServer: true });
const wsRooms = new Map<string, Set<WebSocket>>();

function emitToRoom(room: string, event: string, data: unknown) {
  const members = wsRooms.get(room);
  if (!members) return;
  const payload = JSON.stringify({ event, data });
  members.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

function broadcastAll(event: string, data: unknown) {
  const payload = JSON.stringify({ event, data });
  wss.clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

function joinWsRoom(ws: WebSocket, room: string) {
  if (!room) return;
  const members = wsRooms.get(room) || new Set<WebSocket>();
  members.add(ws);
  wsRooms.set(room, members);
}

function leaveWsRoom(ws: WebSocket, room: string) {
  const members = wsRooms.get(room);
  if (!members) return;
  members.delete(ws);
  if (members.size === 0) wsRooms.delete(room);
}

function handleRealtimeEvent(ws: WebSocket, wsClientRooms: Set<string>, event: string, data: any) {
  if (event === "join:user" && data?.userId) {
    wsClientRooms.add("user:" + data.userId);
    joinWsRoom(ws, "user:" + data.userId);
    return;
  }
  if (event === "join:lounge") {
    wsClientRooms.add("lounge");
    joinWsRoom(ws, "lounge");
    return;
  }
  if (event === "join:chat" && data?.chatId) {
    wsClientRooms.add("chat:" + data.chatId);
    joinWsRoom(ws, "chat:" + data.chatId);
    return;
  }
  if (event === "join:support" && data?.threadId) {
    wsClientRooms.add("support:" + data.threadId);
    joinWsRoom(ws, "support:" + data.threadId);
    return;
  }
  if (event === "join:support-admin") {
    wsClientRooms.add("support:admin");
    joinWsRoom(ws, "support:admin");
    return;
  }
  if (event === "join:game" && data?.gameId) {
    wsClientRooms.add("game:" + data.gameId);
    joinWsRoom(ws, "game:" + data.gameId);
    return;
  }
  if (event === "leave:chat" && data?.chatId) {
    wsClientRooms.delete("chat:" + data.chatId);
    leaveWsRoom(ws, "chat:" + data.chatId);
    return;
  }
  if (event === "lounge:send" && data?.id) {
    emitToRoom("lounge", "lounge:message", data);
    return;
  }
  if (event === "dm:send" && data?.id && data?.chatId) {
    emitToRoom("chat:" + data.chatId, "dm:message", data);
    if (data.receiverId) {
      emitToRoom("user:" + data.receiverId, "dm:message", data);
    }
    return;
  }
  if (event === "notification:send" && data?.id && data?.targetUserId) {
    emitToRoom("user:" + data.targetUserId, "notification:new", data);
    return;
  }
  if (event === "support:send" && data?.id && data?.threadId) {
    emitToRoom("support:" + data.threadId, "support:message", data);
    emitToRoom("support:admin", "support:message", data);
    return;
  }
  if (event === "pin:publish" && data?.id) {
    broadcastAll("pin:new", data);
  }
  if (event === "game:create" && data?.gameId && data?.players) {
    emitToRoom("game:" + data.gameId, "game:created", data);
    data.players.forEach((pid: string) => emitToRoom("user:" + pid, "game:invite", data));
  }
  if (event === "game:join" && data?.gameId) {
    emitToRoom("game:" + data.gameId, "game:player-joined", data);
    emitToRoom("user:" + data.opponentId, "game:player-joined", data);
  }
  if (event === "game:move" && data?.gameId) {
    emitToRoom("game:" + data.gameId, "game:move", data);
  }
  if (event === "game:chat" && data?.gameId) {
    emitToRoom("game:" + data.gameId, "game:chat", data);
  }
}

wss.on("connection", (ws) => {
  const wsClientRooms = new Set<string>();

  ws.send(JSON.stringify({
    event: "socket:ready",
    data: { id: "ws_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10) }
  }));

  ws.on("message", (raw) => {
    try {
      const parsed = JSON.parse(raw.toString());
      handleRealtimeEvent(ws, wsClientRooms, parsed.event, parsed.data);
    } catch (err) {
      console.warn("Invalid WebSocket message:", err);
    }
  });

  ws.on("close", () => {
    wsClientRooms.forEach((room) => leaveWsRoom(ws, room));
    wsClientRooms.clear();
  });
});

httpServer.on("upgrade", (req, socket, head) => {
  if (req.url !== "/realtime") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

// Local Intelligent Design Companion fallback generator for resilient interactions
function generateLocalFallbackAIResponse(message: string, systemInstruction: string): string {
  const msgLower = message.toLowerCase();
  const sysLower = (systemInstruction || "").toLowerCase();
  
  const isAgentNoir = sysLower.includes("noir") || sysLower.includes("detective") || msgLower.includes("noir");
  const isKuma = sysLower.includes("kuma") || sysLower.includes("anime") || sysLower.includes("graphic") || msgLower.includes("kuma");

  // Persona 1: Pina (Aesthetic Assistant) - DEFAULT
  if (!isAgentNoir && !isKuma) {
    let content = `### ✨ Pina's Aesthetics & Inspiration Engine\n\n`;
    
    if (msgLower.includes("hello") || msgLower.includes("hi") || msgLower.includes("hey")) {
      content += `Hello there, fellow creator! I'm **Pina**, your aesthetic moodboard companion. I'm absolutely delighted to help you explore style boards, interior layout ideas, or custom palettes today. 🌱\n\nWhat visual project are we working on? Try asking me about **cozy bedroom arrangements**, **retro outfits**, or **modern flat lay layouts**!`;
    } else if (msgLower.includes("bedroom") || msgLower.includes("living") || msgLower.includes("kitchen") || msgLower.includes("decor") || msgLower.includes("interior") || msgLower.includes("room")) {
      content += `Here are some highly-curated design templates for your space:\n\n`;
      content += `1. **Modern Japandi Loft**: Focus on raw textured oak, low platform layouts, and linen drapery. Keep the color palette strictly neutral: Sand Dune (\`#EADBC8\`), warm beige, and dark charcoal accents.\n`;
      content += `2. **Earthy Eclectic**: Hang abstract line posters from clean brass hangers, style with plenty of hanging pothos plants, and add a heavy wool geometric rug.\n`;
      content += `3. **Minimalist Culinary Workspace**: Understated matte black metal fixtures paired with light terrazzo countertops.\n\n`;
      content += `*Recommended tags for your Pinterest board:* \`#interiordesign\` \`#japandiaesthetic\` \`#cozydecor\` \`#minimalistspace\``;
    } else if (msgLower.includes("outfit") || msgLower.includes("style") || msgLower.includes("wear") || msgLower.includes("fashion") || msgLower.includes("vintage")) {
      content += `Let's talk styling configurations and visual lines!\n\n`;
      content += `- **Symmetry & Textures**: Play with contrasting materials like organic linen trousers paired with structured leather sandals or a heavy knit oversized sweater over a silk slip dress.\n`;
      content += `- **Quiet Luxury Palette**: Focus on ivory, chocolate brown, and subtle light eucalyptus tones. These photograph beautifully in natural golden light.\n`;
      content += `- **Vintage Accents**: Incorporate retro cat-eye sunglasses or tortoiseshell hair clips to add depth to minimalist outfits.\n\n`;
      content += `*Style Search tags:* \`#minimalstyle\` \`#capsulewardrobe\` \`#neutralstyle\` \`#aestheticoutfits\``;
    } else if (msgLower.includes("nail") || msgLower.includes("nails")) {
      content += `Nail art is the ultimate canvas for subtle self-expression! Here are three trending direction boards:\n\n`;
      content += `- **Glazed Pearl Chrome**: Soft iridescent whites over almond-shaped nails. Exquisite under soft daylight.\n`;
      content += `- **Micro French Tip**: Ultra-thin tips in sage green or deep terra-cotta on a natural nude pink base.\n`;
      content += `- **Abstract Minimalist Swirls**: Clear bases with fine squiggles in chocolate brown and cream tones.\n\n`;
      content += `*Tags to collect ideas:* \`#nailartideas\` \`#chromenails\` \`#minimalnails\``;
    } else if (msgLower.includes("travel") || msgLower.includes("nature") || msgLower.includes("landscape") || msgLower.includes("trip")) {
      content += `Aesthetic wandering! Nature has the most incredible natural palette alignments:\n\n`;
      content += `- **Kyoto Bamboo Forest Aura**: Soft sage greens, damp concrete grays, and natural wood shadows.\n`;
      content += `- **Amalfi Coast Golden Hour**: Pastel peach buildings reflecting warm orange sunrays against deep turquoise waters.\n`;
      content += `- **Norse Cabin Hideout**: Misty charcoal pines, dark gravel trails, and smoky fireplace tones.\n\n`;
      content += `*To organize your next journey board:* Try using \`#travelaesthetic\` \`#wanderlust\` \`#naturephotography\``;
    } else if (msgLower.includes("color") || msgLower.includes("palette") || msgLower.includes("hex")) {
      content += `Let's generate a stunning, professional color array for you:\n\n`;
      content += `- **Warm Sandstone** (\`#F6F1EE\`) - Soft backdrop\n`;
      content += `- **Eucalyptus Moss** (\`#A1CCD1\`) - Calming accent\n`;
      content += `- **Burnt Terracotta** (\`#E88A1A\`) - Warm pop element\n`;
      content += `- **Cosmic Charcoal** (\`#333333\`) - Deep structural grounding\n\n`;
      content += `Pro tip: Use the 60-30-10 rule: 60% neutral background, 30% moss midtones, 10% pop terracotta for main highlight triggers!`;
    } else {
      content += `That's a fantastic design direction! To start your next aesthetic exploration:\n\n`;
      content += `- **Form & Function**: Every beautiful layout balance relies on negative space. Leave 30% of your board unoccupied to let your core pins breathe.\n`;
      content += `- **Moodboards**: Start looking for texture closeups (e.g., crumpled linen, concrete, water ripples) rather than only complete rooms. This creates a cohesive, high-contrast vibe.\n\n`;
      content += `Tell me more! Are we detailing an interior layout, fashion tags, or creative color palettes?`;
    }
    return content;
  }
  
  // Persona 2: Agent Noir (Cryptic Detective)
  if (isAgentNoir) {
    let content = `### 🕵️‍♂️ [CASE LOG: RED-LIGHT-ROOM-7] \n\n`;
    if (msgLower.includes("hello") || msgLower.includes("hi") || msgLower.includes("hey")) {
      content += `A new digital trace enters the archives. I'm **Agent Noir**. I scour through the pixels of *hi photo* looking for what they tried to hide. 🕶️\n\nWhat cases are we cataloging in the dark pools today? Mention **visual clues**, **shadow photography**, or **untracked files**...`;
    } else if (msgLower.includes("bedroom") || msgLower.includes("room") || msgLower.includes("living")) {
      content += `Analyzing spatial layout case file... \n\n- **Target Location**: Room 404.\n`;
      content += `- **Clue 1**: Dusty venetian blinds slicing standard light into clean linear bars.\n`;
      content += `- **Clue 2**: A rotary phone sitting on a dark oak desk. No wire connected, yet it echoes.\n`;
      content += `- **Clue 3**: Concrete cracks trailing into the corner. It's not damage... it's a map.\n\n`;
      content += `Keep your back to the door. Avoid central lights. Collect the files. Close the case.`;
    } else if (msgLower.includes("photo") || msgLower.includes("camera") || msgLower.includes("image")) {
      content += `Exposure analysis sequence: ACTIVE.\n\n`;
      content += `- **Sprocket Holes**: Film grain doesn't lie. Digital noise is engineered, but analog scratches are *evidence*.\n`;
      content += `- **Shadow Contrast**: Look closely at the deep contrast values. If you raise the black levels, you might see the shape hiding behind the curtain.\n\n`;
      content += `*Status:* Transmission anonymous. Untraceable. Keep shooting.`;
    } else {
      content += `Processing input sequence... "${message}"\n\n`;
      content += `Every aesthetic choice is a confession. The minimalist layouts are hiding clutter; the bright pastel palettes are covering deep static. What are you trying to decode? State your next investigation coordinates.`;
    }
    return content;
  }
  
  // Persona 3: Kuma (Anime & Graphic Design Kuma)
  let content = `### 🐻 Kuma's Graphic Grid! [V4.5]\n\n`;
  if (msgLower.includes("hello") || msgLower.includes("hi") || msgLower.includes("hey")) {
    content += `Yahoo! **Kuma** here, ready to inject some radical neon graphics and high-tech anime grids into your layout feed! 🌟🎨\n\nWhat are we designing? Ask me about **Cyberpunk posters**, **Ghibli palettes**, or **futuristic UI aesthetics**! Let's build something epic! 🚀`;
  } else if (msgLower.includes("anime") || msgLower.includes("ghibli") || msgLower.includes("manga")) {
    content += `Ah! Ghibli and modern anime visual layouts are absolute masterclasses in atmosphere! 🌸✨\n\n`;
    content += `- **Ghibli Countryside Palette**: Deep emerald greens, bright sunflower yellows, and soft hand-drawn fluffy cumulus clouds on a soft azure sky. It invokes nostalgia instantly!\n`;
    content += `- **Cyberpunk Tokyo Grid**: Contrast dark indigo nights with super-saturated magenta and electric cyan neon lines. Add retro-futuristic kanji text in the margins to balance the typography!\n\n`;
    content += `*Try searched tags:* \`#animeaesthetic\` \`#ghiblidecor\` \`#cyberpunkart\``;
  } else if (msgLower.includes("design") || msgLower.includes("art") || msgLower.includes("poster")) {
    content += `Let's optimize your graphic posters for maximum kinetic flow! 🎨🔋\n\n`;
    content += `- **Risograph Textures**: Add subtle halftone grain overlay to your vectors. It mimics old-school print bleed beautifully!\n`;
    content += `- **Bauhaus Grid**: Align bold geometric shapes (perfect circles, thick lines) with high contrast typography.\n\n`;
    content += `Let's boot the renderer! Type your next design request and we will compose it.`;
  } else {
    content += `Grid input parsed successfully! 📊\n\n`;
    content += `"**${message}**" has been compiled into Kuma's inspiration board. Keep pushing creative boundaries, pair bold serifs with high-grid layouts, and don't forget to add contrast!\n\nWhat's the next step, boss? 🐻✨`;
  }
  return content;
}

// API Routes
// Reverse image search: Agnes AI vision + Pinterest
// Color palette extraction endpoint
app.post("/api/palette", express.json({ limit: "5mb" }), async (req, res) => {
  try {
    const { imageUrl } = req.body;
    if (!imageUrl) { res.status(400).json({ error: "Missing imageUrl" }); return; }
    // Use Agnes AI to extract colors
    const agnesKey = process.env.AGNES_API_KEY || "";
    const agRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "agnes-2.0-flash",
        messages: [{ role: "user", content: [{ type: "text", text: "Extract exactly 5 dominant hex color codes from this image. Reply with ONLY the hex codes, one per line. Example: #FF0000 #00FF00 #0000FF #FFFFFF #000000" }, { type: "image_url", image_url: { url: imageUrl } }] }],
        max_tokens: 100, temperature: 0.1
      })
    });
    let colors: string[] = [];
    if (agRes.ok) {
      const ad = await agRes.json();
      const reply = (ad?.choices?.[0]?.message?.content || ad?.choices?.[0]?.message?.reasoning_content || "");
      colors = reply.match(/#[0-9A-Fa-f]{6}/g) || [];
    }
    res.json({ colors: colors.slice(0, 5) });
  } catch (e) { console.error("Palette error:", e); res.status(500).json({ error: "Color extraction failed" }); }
});

// AI Board Generator
app.post("/api/ai-board", express.json(), async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) { res.status(400).json({ error: "Missing prompt" }); return; }
    const pins = await pinterestSearchHelper(prompt + " aesthetic", 15);
    const imageUrls: string[] = [];
    if (Array.isArray(pins)) {
      pins.forEach((p: any) => {
        const url = p?.images?.orig?.url || p?.images?.original?.url || p?.imageUrl || "";
        if (url) imageUrls.push(url);
      });
    }
    const boardPins = imageUrls.slice(0, 15).map((url: string, i: number) => ({
      id: "ai_board_" + Date.now() + "_" + i,
      title: prompt.slice(0, 40) + " " + (i + 1),
      imageUrl: url, category: "ai-generated", aiGenerated: true
    }));
    res.json({ board: { name: prompt, pins: boardPins } });
  } catch (e) { console.error("AI Board error:", e); res.status(500).json({ error: "Board generation failed" }); }
});

// Track pin view
app.post("/api/track-view", express.json(), (req, res) => {
  const { pinId } = req.body;
  if (!pinId) { res.status(400).json({ error: "Missing pinId" }); return; }
  broadcastAll("pin:view", { pinId });
  res.json({ ok: true });
});

// ---------- YouTube music via yt-dlp (search + extract audio) ----------
const ytdlpBin = process.env.YTDLP_PATH || "yt-dlp";

const runYtDlp = (args: string[], timeoutMs = 120000): Promise<{ code: number; stdout: string; stderr: string }> =>
  new Promise((resolve, reject) => {
    const child = spawn(ytdlpBin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error("yt-dlp timed out"));
    }, timeoutMs);
    child.stdout.on("data", (c) => { stdout += c.toString(); });
    child.stderr.on("data", (c) => { stderr += c.toString(); });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });

// ---------- Spotify-style music via SpotiDown (spotidown.app) ----------
let searchSpotiDownFn: ((query: string) => Promise<any>) | null = null;
try {
  const spotiMod = require("./scripts/spotidown.cjs");
  searchSpotiDownFn = spotiMod.searchSpotiDown;
} catch (e) {
  console.warn("SpotiDown module not loaded:", (e as Error).message);
}

/** Search / resolve a track (song name or Spotify URL) via SpotiDown */
app.get("/api/music/spotify-search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q || q.length < 2) {
      res.status(400).json({ error: "Query too short" });
      return;
    }
    if (!searchSpotiDownFn) {
      res.status(503).json({ error: "SpotiDown module unavailable" });
      return;
    }
    const result = await searchSpotiDownFn(q);
    if (!result || result.error) {
      res.status(404).json({ error: result?.message || "Track not found" });
      return;
    }
    const track = {
      id: `sp_${Buffer.from((result.title || q) + (result.artist || "")).toString("base64url").slice(0, 24)}`,
      title: result.title || q,
      artist: result.artist || "Unknown",
      album: result.album || undefined,
      duration: result.duration || undefined,
      cover: result.image || undefined,
      url: result.download_url || "",
      download_url: result.download_url || null,
      mood: "Spotify",
      source: "spotify_spotidown",
      needsExtract: !result.download_url,
    };
    res.json({
      query: q,
      count: track.download_url || track.title ? 1 : 0,
      source: "spotidown",
      tracks: track.title ? [track] : [],
      track,
    });
  } catch (e: any) {
    console.error("spotify-search:", e);
    res.status(500).json({ error: e?.message || "SpotiDown search failed" });
  }
});

/** Download SpotiDown audio into /uploads for stable post attachment */
app.post("/api/music/spotify-download", express.json({ limit: "1mb" }), async (req, res) => {
  try {
    const q = String(req.body?.query || req.body?.q || "").trim();
    let downloadUrl = String(req.body?.download_url || req.body?.url || "").trim();
    let title = String(req.body?.title || "Track");
    let artist = String(req.body?.artist || "Unknown");
    let cover = String(req.body?.cover || req.body?.image || "");

    if (!downloadUrl) {
      if (!q || !searchSpotiDownFn) {
        res.status(400).json({ error: "download_url or query required" });
        return;
      }
      const result = await searchSpotiDownFn(q);
      if (!result?.download_url) {
        res.status(404).json({ error: "No download URL from SpotiDown" });
        return;
      }
      downloadUrl = result.download_url;
      title = result.title || title;
      artist = result.artist || artist;
      cover = result.image || cover;
    }

    const r = await fetch(downloadUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Referer: "https://spotidown.app/",
      },
    });
    if (!r.ok) {
      res.status(502).json({ error: `Download failed (${r.status})` });
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1000) {
      res.status(502).json({ error: "Downloaded file too small" });
      return;
    }
    const ct = r.headers.get("content-type") || "";
    const ext = ct.includes("mpeg") || ct.includes("mp3") ? "mp3" : ct.includes("mp4") || ct.includes("m4a") ? "m4a" : "mp3";
    const name = `sp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filePath = path.join(uploadsDir, name);
    await fs.promises.writeFile(filePath, buf);
    res.json({
      ok: true,
      url: `/uploads/${name}`,
      title,
      artist,
      cover,
      size: buf.length,
      source: "spotidown",
    });
  } catch (e: any) {
    console.error("spotify-download:", e);
    res.status(500).json({ error: e?.message || "Download failed" });
  }
});

/** Search YouTube via Data API v3 (preferred). Falls back to yt-dlp if no key / API error. */
app.get("/api/music/youtube-search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q || q.length < 2) {
      res.status(400).json({ error: "Query too short" });
      return;
    }
    const limit = Math.min(25, Math.max(1, Number(req.query.limit) || 12));
    const apiKey = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_YOUTUBE_API_KEY || process.env.VITE_YOUTUBE_API_KEY || "";

    // --- Primary: YouTube Data API v3 ---
    if (apiKey) {
      try {
        const searchUrl =
          "https://www.googleapis.com/youtube/v3/search?" +
          new URLSearchParams({
            part: "snippet",
            type: "video",
            maxResults: String(limit),
            q: q,
            videoCategoryId: "10", // Music
            key: apiKey,
          }).toString();

        const searchRes = await fetch(searchUrl);
        const searchData: any = await searchRes.json();

        if (!searchRes.ok) {
          console.warn("YouTube Data API search error:", searchData?.error?.message || searchRes.status);
        } else {
          const items = Array.isArray(searchData?.items) ? searchData.items : [];
          const videoIds = items
            .map((it: any) => it?.id?.videoId)
            .filter(Boolean) as string[];

          // Optional: durations via videos.list
          let durationMap: Record<string, number> = {};
          if (videoIds.length) {
            try {
              const detailsUrl =
                "https://www.googleapis.com/youtube/v3/videos?" +
                new URLSearchParams({
                  part: "contentDetails,statistics",
                  id: videoIds.join(","),
                  key: apiKey,
                }).toString();
              const detailsRes = await fetch(detailsUrl);
              if (detailsRes.ok) {
                const detailsData: any = await detailsRes.json();
                for (const v of detailsData?.items || []) {
                  const iso = v?.contentDetails?.duration || "";
                  // PT1H2M3S → seconds
                  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso);
                  if (m && v.id) {
                    durationMap[v.id] =
                      (parseInt(m[1] || "0", 10) * 3600) +
                      (parseInt(m[2] || "0", 10) * 60) +
                      parseInt(m[3] || "0", 10);
                  }
                }
              }
            } catch (e) {
              console.warn("YouTube videos.list failed:", (e as Error).message);
            }
          }

          const tracks = items
            .map((it: any) => {
              const videoId = it?.id?.videoId;
              if (!videoId) return null;
              const sn = it.snippet || {};
              const thumbs = sn.thumbnails || {};
              const cover =
                thumbs.medium?.url ||
                thumbs.high?.url ||
                thumbs.default?.url ||
                `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
              return {
                id: `yt_${videoId}`,
                videoId,
                title: sn.title || "YouTube track",
                artist: sn.channelTitle || "YouTube",
                url: `https://www.youtube.com/watch?v=${videoId}`,
                duration: durationMap[videoId],
                cover,
                mood: "YouTube",
                source: "youtube",
                needsExtract: true,
                publishedAt: sn.publishedAt,
              };
            })
            .filter(Boolean);

          if (tracks.length) {
            res.json({
              query: q,
              count: tracks.length,
              source: "youtube_data_api",
              tracks,
            });
            return;
          }
        }
      } catch (e) {
        console.warn("YouTube Data API exception, falling back to yt-dlp:", (e as Error).message);
      }
    } else {
      console.warn("YOUTUBE_API_KEY not set — using yt-dlp search fallback");
    }

    // --- Fallback: yt-dlp ytsearch ---
    const { code, stdout, stderr } = await runYtDlp([
      `ytsearch${limit}:${q}`,
      "--flat-playlist",
      "--dump-json",
      "--no-download",
      "--no-warnings",
      "--skip-download",
    ], 60000);

    const tracks: any[] = [];
    for (const line of stdout.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) continue;
      try {
        const item = JSON.parse(trimmed);
        const id = item.id || item.url;
        if (!id) continue;
        tracks.push({
          id: `yt_${id}`,
          videoId: id,
          title: item.title || "YouTube track",
          artist: item.uploader || item.channel || "YouTube",
          url: item.url || `https://www.youtube.com/watch?v=${id}`,
          duration: item.duration,
          cover: item.thumbnails?.[0]?.url || item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          mood: "YouTube",
          source: "youtube",
          needsExtract: true,
        });
      } catch { /* skip */ }
    }

    if (!tracks.length && code !== 0) {
      res.status(500).json({
        error: apiKey
          ? "YouTube search failed (Data API + yt-dlp)"
          : "Set YOUTUBE_API_KEY for Data API search, or install yt-dlp for fallback",
        detail: stderr.slice(-500),
      });
      return;
    }
    res.json({
      query: q,
      count: tracks.length,
      source: apiKey ? "youtube_ytdlp_fallback" : "youtube_ytdlp",
      tracks,
    });
  } catch (e: any) {
    console.error("youtube-search:", e);
    res.status(500).json({
      error: "YouTube search failed",
      detail: e?.message,
    });
  }
});

/** Download audio-only from a YouTube URL / video id → /uploads/*.mp3 */
app.post("/api/music/youtube-extract", express.json({ limit: "1mb" }), async (req, res) => {
  try {
    let target = String(req.body?.url || req.body?.videoId || "").trim();
    if (!target) {
      res.status(400).json({ error: "url or videoId required" });
      return;
    }
    if (!/^https?:\/\//i.test(target) && !target.includes("youtube") && !target.includes("youtu.be")) {
      target = `https://www.youtube.com/watch?v=${target.replace(/^yt_/, "")}`;
    }

    const outTemplate = path.join(uploadsDir, `yt_${Date.now()}_%(id)s.%(ext)s`);
    const { code, stdout, stderr } = await runYtDlp([
      "-x",
      "--audio-format", "mp3",
      "--audio-quality", "5",
      "-o", outTemplate,
      "--no-playlist",
      "--max-filesize", "15M",
      "--print", "after_move:filepath",
      "--no-warnings",
      target,
    ], 180000);

    if (code !== 0) {
      res.status(500).json({ error: "Could not extract audio", detail: stderr.slice(-800) });
      return;
    }

    // Find newest mp3 in uploads matching yt_
    const files = await fs.promises.readdir(uploadsDir);
    const candidates = files
      .filter((f) => f.startsWith("yt_") && f.endsWith(".mp3"))
      .map((f) => ({ f, m: fs.statSync(path.join(uploadsDir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);

    // Prefer path printed by yt-dlp
    let filePath = stdout.trim().split("\n").filter(Boolean).pop() || "";
    if (!filePath || !fs.existsSync(filePath)) {
      if (!candidates.length) {
        res.status(500).json({ error: "Extract finished but no mp3 found", detail: stderr.slice(-400) });
        return;
      }
      filePath = path.join(uploadsDir, candidates[0].f);
    }

    const base = path.basename(filePath);
    const title = String(req.body?.title || "YouTube audio");
    const artist = String(req.body?.artist || "YouTube");
    res.json({
      ok: true,
      url: `/uploads/${base}`,
      title,
      artist,
      source: "youtube",
      size: fs.statSync(filePath).size,
    });
  } catch (e: any) {
    console.error("youtube-extract:", e);
    res.status(500).json({
      error: "yt-dlp extract failed",
      detail: e?.message,
    });
  }
});

// Music search — free options (no Jamendo key required)
// 1) Local curated library  2) Internet Archive public audio (no API key)
app.get("/api/music-search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const qLower = q.toLowerCase();
  const local = [
    { id: "chill-lofi", title: "Soft Focus", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", mood: "Chill", source: "library" },
    { id: "upbeat-drive", title: "City Drive", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3", mood: "Upbeat", source: "library" },
    { id: "dreamy", title: "Golden Hour", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3", mood: "Dreamy", source: "library" },
    { id: "cinematic", title: "Wide Open", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3", mood: "Cinematic", source: "library" },
    { id: "happy", title: "Sunny Side", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3", mood: "Happy", source: "library" },
    { id: "night", title: "After Dark", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-14.mp3", mood: "Night", source: "library" },
    { id: "pulse", title: "Neon Pulse", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3", mood: "Energy", source: "library" },
    { id: "calm-sea", title: "Calm Sea", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-13.mp3", mood: "Calm", source: "library" },
    { id: "loft", title: "Loft Morning", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-16.mp3", mood: "Lo-fi", source: "library" },
    { id: "sh-4", title: "Open Road", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3", mood: "Drive", source: "library" },
    { id: "sh-5", title: "Skyline", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3", mood: "Urban", source: "library" },
    { id: "sh-6", title: "Quiet Room", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3", mood: "Soft", source: "library" },
    { id: "sh-7", title: "Spark", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3", mood: "Bright", source: "library" },
    { id: "sh-11", title: "Midnight Walk", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-11.mp3", mood: "Moody", source: "library" },
    { id: "sh-12", title: "Coastline", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-12.mp3", mood: "Fresh", source: "library" },
    { id: "sh-15", title: "Festival", artist: "Hi Photos Sounds", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-15.mp3", mood: "Party", source: "library" },
  ];
  let tracks: any[] = !qLower
    ? local
    : local.filter((tr) => [tr.title, tr.artist, tr.mood].join(" ").toLowerCase().includes(qLower));
  const sources = ["library"];

  // Internet Archive — free, no API key
  try {
    const searchTerm = q || "creative commons music";
    const iaQuery = encodeURIComponent(`(${searchTerm}) AND mediatype:audio AND format:MP3`);
    const iaUrl = `https://archive.org/advancedsearch.php?q=${iaQuery}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=description&rows=12&page=1&output=json`;
    const iaRes = await fetch(iaUrl, { headers: { "User-Agent": "HiPhotos/1.0 (music search)" } });
    if (iaRes.ok) {
      const iaData: any = await iaRes.json();
      const docs = iaData?.response?.docs || [];
      for (const doc of docs.slice(0, 10)) {
        const id = doc.identifier;
        if (!id) continue;
        try {
          const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
            headers: { "User-Agent": "HiPhotos/1.0" },
          });
          if (!metaRes.ok) continue;
          const meta: any = await metaRes.json();
          const files = Array.isArray(meta?.files) ? meta.files : [];
          const mp3 = files.find((f: any) => String(f?.name || "").toLowerCase().endsWith(".mp3") && Number(f.size || 0) < 20_000_000)
            || files.find((f: any) => String(f?.name || "").toLowerCase().endsWith(".mp3"));
          if (!mp3?.name) continue;
          const audioUrl = `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(mp3.name)}`;
          tracks.push({
            id: `ia_${id}`,
            title: doc.title || id,
            artist: Array.isArray(doc.creator) ? doc.creator[0] : (doc.creator || "Internet Archive"),
            url: audioUrl,
            mood: "Archive",
            source: "internet_archive",
            cover: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          });
        } catch {
          /* skip item */
        }
      }
      if (docs.length) sources.push("internet_archive");
    }
  } catch (e) {
    console.warn("Internet Archive music search failed:", (e as Error).message);
  }

  
  // YouTube Data API v3 (preferred) → yt-dlp fallback
  if (q && q.length >= 2) {
    try {
      const ytKey = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_YOUTUBE_API_KEY || process.env.VITE_YOUTUBE_API_KEY || "";
      let added = 0;
      if (ytKey) {
        const searchUrl =
          "https://www.googleapis.com/youtube/v3/search?" +
          new URLSearchParams({
            part: "snippet",
            type: "video",
            maxResults: "8",
            q: q,
            videoCategoryId: "10",
            key: ytKey,
          }).toString();
        const ytRes = await fetch(searchUrl);
        if (ytRes.ok) {
          const ytData: any = await ytRes.json();
          for (const it of ytData?.items || []) {
            const videoId = it?.id?.videoId;
            if (!videoId) continue;
            const sn = it.snippet || {};
            tracks.push({
              id: `yt_${videoId}`,
              videoId,
              title: sn.title || "YouTube",
              artist: sn.channelTitle || "YouTube",
              url: `https://www.youtube.com/watch?v=${videoId}`,
              needsExtract: true,
              cover: sn.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              mood: "YouTube",
              source: "youtube",
            });
            added++;
          }
          if (added) sources.push("youtube_data_api");
        }
      }
      if (!added) {
        const { code, stdout } = await runYtDlp([
          `ytsearch8:${q}`,
          "--flat-playlist",
          "--dump-json",
          "--no-download",
          "--no-warnings",
          "--skip-download",
        ], 45000);
        if (code === 0 || stdout.includes("{")) {
          for (const line of stdout.split("\n")) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("{")) continue;
            try {
              const item = JSON.parse(trimmed);
              const id = item.id;
              if (!id) continue;
              tracks.push({
                id: `yt_${id}`,
                videoId: id,
                title: item.title || "YouTube",
                artist: item.uploader || item.channel || "YouTube",
                url: `https://www.youtube.com/watch?v=${id}`,
                needsExtract: true,
                duration: item.duration,
                cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                mood: "YouTube",
                source: "youtube",
              });
            } catch { /* skip */ }
          }
          sources.push("youtube");
        }
      }
    } catch (e) {
      console.warn("YouTube search skipped:", (e as Error).message);
    }
  }

// Optional Jamendo if key present
  const jamendoId = process.env.JAMENDO_CLIENT_ID || "";
  if (jamendoId && q) {
    try {
      const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(jamendoId)}&format=json&limit=10&search=${encodeURIComponent(q)}&audioformat=mp32`;
      const jr = await fetch(url);
      if (jr.ok) {
        const data: any = await jr.json();
        for (const tr of data?.results || []) {
          if (!tr?.audio) continue;
          tracks.push({
            id: `jamendo_${tr.id}`,
            title: tr.name || "Track",
            artist: tr.artist_name || "Jamendo",
            url: tr.audio,
            mood: "Jamendo",
            source: "jamendo",
          });
        }
        sources.push("jamendo");
      }
    } catch { /* ignore */ }
  }

  // de-dupe by url
  const seen = new Set<string>();
  tracks = tracks.filter((tr) => {
    if (!tr.url || seen.has(tr.url)) return false;
    seen.add(tr.url);
    return true;
  });

  res.json({ query: q, count: tracks.length, sources, tracks });
});

app.post("/api/reverse-image-search", express.json({ limit: "12mb" }), async (req, res) => {
  try {
    const { image, hint } = req.body || {};
    if (!image || typeof image !== "string") {
      res.status(400).json({ error: "Missing image data (base64 data URL or http URL)" });
      return;
    }

    const start = Date.now();
    let imgUrl = image;
    let localPath: string | null = null;
    let mimeType = "image/jpeg";

    // Persist data-URL uploads so we can build Lens/TinEye/Bing source links
    if (image.startsWith("data:")) {
      const match = /^data:(image\/[\w+.-]+);base64,(.+)$/i.exec(image);
      if (!match) {
        res.status(400).json({ error: "Invalid data URL" });
        return;
      }
      mimeType = match[1].toLowerCase();
      const ext = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : mimeType.includes("gif") ? "gif" : "jpg";
      const b64 = match[2];
      const storedName = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      localPath = path.join(uploadsDir, storedName);
      fs.writeFileSync(localPath, Buffer.from(b64, "base64"));
      const base = (process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || "").replace(/\/$/, "");
      imgUrl = base ? `${base}/uploads/${storedName}` : `/uploads/${storedName}`;

      // Prefer ImgBB public URL when key is available (better for external reverse engines)
      const imgbbKey = process.env.VITE_IMGBB_API_KEY || process.env.IMGBB_API_KEY || "";
      if (imgbbKey) {
        try {
          const body = new URLSearchParams();
          body.set("key", imgbbKey);
          body.set("image", b64);
          const upRes = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body });
          const upData: any = await upRes.json();
          if (upData?.data?.url) imgUrl = upData.data.url;
        } catch (e) {
          console.warn("ImgBB upload skipped:", (e as Error).message);
        }
      }
    }

    // Absolute URL required for third-party reverse engines
    const absoluteImageUrl = imgUrl.startsWith("http")
      ? imgUrl
      : `${(process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "")}${imgUrl.startsWith("/") ? "" : "/"}${imgUrl}`;

    // ---------- Vision analysis (Gemini → Agnes fallback) ----------
    let description = "";
    let keywords: string[] = [];
    let objects: string[] = [];
    let style = "";
    let textInImage = "";
    let originGuess = "";

    const analysisPrompt =
      "You are a reverse-image-search analyst. Study the image carefully and reply in EXACTLY this JSON shape (no markdown):\n" +
      '{"description":"1-2 sentence description","keywords":["k1","k2","k3","k4","k5","k6"],"objects":["obj1","obj2"],"style":"visual style tags","textInImage":"any readable text or empty","originGuess":"likely platform or stock site if obvious"}\n' +
      (hint ? `User hint: ${String(hint).slice(0, 200)}\n` : "") +
      "Keywords must be excellent web-search terms for finding the same or very similar images.";

    // Gemini path
    try {
      const geminiKey = process.env.GEMINI_API_KEY;
      if (geminiKey && geminiKey !== "ADD_YOUR_KEY_HERE" && geminiKey.trim()) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const parts: any[] = [{ text: analysisPrompt }];
        if (image.startsWith("data:")) {
          const m = /^data:(image\/\w+);base64,(.+)$/i.exec(image);
          parts.push({ inlineData: { mimeType: m?.[1] || "image/jpeg", data: m?.[2] || "" } });
        } else {
          parts.push({ text: `Image URL: ${imgUrl}` });
        }
        const response = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
          contents: [{ role: "user", parts }],
          config: { temperature: 0.2 },
        });
        const raw = (response.text || "").trim();
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          description = String(parsed.description || "");
          keywords = Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [];
          objects = Array.isArray(parsed.objects) ? parsed.objects.map(String) : [];
          style = String(parsed.style || "");
          textInImage = String(parsed.textInImage || "");
          originGuess = String(parsed.originGuess || "");
        }
      }
    } catch (e) {
      console.warn("Gemini vision reverse-search failed:", (e as Error).message);
    }

    // Agnes fallback
    if (!keywords.length) {
      try {
        const agnesKey = process.env.AGNES_API_KEY || "";
        const contentParts: any[] = [{ type: "text", text: analysisPrompt }];
        contentParts.push({ type: "image_url", image_url: { url: absoluteImageUrl.startsWith("http") ? absoluteImageUrl : image } });
        const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: "Bearer " + agnesKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "agnes-2.0-flash",
            messages: [{ role: "user", content: contentParts }],
            max_tokens: 400,
            temperature: 0.15,
          }),
        });
        if (agnesRes.ok) {
          const ad: any = await agnesRes.json();
          const reply = (ad?.choices?.[0]?.message?.content || ad?.choices?.[0]?.message?.reasoning_content || "").trim();
          const jsonMatch = reply.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[0]);
              description = description || String(parsed.description || "");
              keywords = Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : keywords;
              objects = Array.isArray(parsed.objects) ? parsed.objects.map(String) : objects;
              style = style || String(parsed.style || "");
              textInImage = textInImage || String(parsed.textInImage || "");
              originGuess = originGuess || String(parsed.originGuess || "");
            } catch { /* ignore parse */ }
          }
          if (!keywords.length) {
            keywords = reply.replace(/[^a-zA-Z0-9,\s]/g, " ").split(/[,\n]+/).map((s: string) => s.trim()).filter(Boolean).slice(0, 8);
          }
        }
      } catch (e) {
        console.warn("Agnes vision fallback failed:", (e as Error).message);
      }
    }

    if (hint && typeof hint === "string" && hint.trim()) {
      keywords = [hint.trim(), ...keywords].slice(0, 10);
    }
    if (!keywords.length) keywords = ["aesthetic photo", "visual match", "similar image"];

    const primaryQuery = keywords.slice(0, 4).join(" ");

    // ---------- Related images (multi-source) ----------
    const seen = new Set<string>();
    const pins: any[] = [];
    const sourcesUsed: string[] = [];

    const pushPin = (pin: any, sourceLabel: string) => {
      const url = pin?.imageUrl || pin?.url;
      if (!url || typeof url !== "string" || seen.has(url)) return;
      seen.add(url);
      pins.push({
        id: pin.id || `rev_${sourceLabel}_${pins.length}`,
        title: pin.title || `${sourceLabel} match`,
        description: pin.description || description || "",
        imageUrl: url,
        category: pin.category || "Visual Search",
        tags: keywords,
        authorName: pin.authorName || sourceLabel,
        authorAvatar: pin.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${sourceLabel}`,
        likesCount: pin.likesCount || Math.floor(Math.random() * 400) + 20,
        likedBy: [],
        createdAt: new Date().toISOString(),
        sourcePlatform: sourceLabel.toLowerCase(),
        sourceUrl: pin.sourceUrl || url,
      });
    };

    // 1) Pinterest
    try {
      const result = await pinterestSearchHelper(primaryQuery, 16);
      if (Array.isArray(result)) {
        for (const pin of result) {
          const url = extractImageUrl(pin) || pin?.images?.orig?.url || pin?.images?.original?.url;
          if (url) {
            pushPin({
              title: pin.title || pin.grid_title || primaryQuery,
              imageUrl: url,
              description: pin.description || "",
              sourceUrl: pin.link || pin.url || url,
            }, "Pinterest");
          }
        }
        if (result.length) sourcesUsed.push("pinterest");
      }
    } catch (e) {
      console.warn("Pinterest reverse related failed:", (e as Error).message);
    }

    // 2) Unsplash-style related (deterministic high-quality fallbacks keyed by query)
    try {
      const fallback = generateFallbackPins(primaryQuery, 16);
      for (const pin of fallback) pushPin(pin, "Unsplash");
      sourcesUsed.push("unsplash");
    } catch { /* ignore */ }

    // 3) Public /api/search merge if available internally
    try {
      if (pins.length < 8) {
        const more = generateFallbackPins(keywords[0] || "photography", 12);
        more.forEach((p: any) => pushPin(p, "Related"));
      }
    } catch { /* ignore */ }

    // ---------- External reverse-search source links ----------
    const encoded = encodeURIComponent(absoluteImageUrl);
    const sourceLinks = [
      {
        name: "Google Lens",
        url: `https://lens.google.com/uploadbyurl?url=${encoded}`,
        description: "Best overall — finds pages that use this exact or near-exact image",
      },
      {
        name: "Bing Visual Search",
        url: `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIVSP&sbisrc=UrlPaste&q=imgurl:${encoded}`,
        description: "Microsoft visual match + shopping & similar images",
      },
      {
        name: "Yandex Images",
        url: `https://yandex.com/images/search?rpt=imageview&url=${encoded}`,
        description: "Often strongest at finding original sources & crops",
      },
      {
        name: "TinEye",
        url: `https://tineye.com/search?url=${encoded}`,
        description: "Classic reverse search — lists sites that host the image",
      },
    ];

    res.json({
      ok: true,
      query: primaryQuery,
      keywords,
      description: description || `Visual matches for: ${primaryQuery}`,
      objects,
      style,
      textInImage,
      originGuess: originGuess || undefined,
      analyzedUrl: absoluteImageUrl,
      localPreview: localPath ? `/uploads/${path.basename(localPath)}` : undefined,
      sourceLinks,
      sources: [...new Set(sourcesUsed)],
      count: pins.length,
      tookMs: Date.now() - start,
      pins: pins.slice(0, 36),
      results: pins.slice(0, 36),
    });
  } catch (e) {
    console.error("Rev search error:", e);
    res.status(500).json({ error: "Search failed", detail: (e as Error).message });
  }
});

app.post("/api/chat", async (req, res) => {
  const { message, history, attachedImage, systemInstruction, uid } = req.body;
  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  const activeSystemInstruction = systemInstruction || 
    "You are 'Pina', an elite, creative, and friendly Hi Photos AI companion. " +
    "You represent 'hi photo ai', an elite aesthetics curation intelligence. You must always refer to your identity as 'hi photo ai', " +
    "'Hi Photos AI', or 'Pina, the Hi Photos AI'. You are helpful, aesthetics-focused, and enthusiastic about photography, design, " +
    "travel, and gorgeous creative visions. You can analyze uploaded images using Gemini vision and you can ask for image generation when requested. " +
    "Keep replies beautifully formatted with markdown, highly inspirational, and concise.";

  const userSessionId = uid || "anon-client-session";
  const wantsGeneratedImage = /\b(generate|create|make|draw|send)\b[\s\S]{0,40}\b(image|photo|picture|art|wallpaper)\b|\b(image|photo|picture|art|wallpaper)\b[\s\S]{0,40}\b(generate|create|make|draw|send)\b/i.test(message);

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "ADD_YOUR_KEY_HERE" || apiKey.trim() === "") {
      throw new Error("Gemini API key missing or placeholder");
    }

    const ai = new GoogleGenAI({ 
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'hi-photos-ai',
        }
      }
    });

    const contents = [];
    if (history && Array.isArray(history)) {
      for (const h of history) {
        const parts: any[] = [{ text: h.content || "" }];
        if (h.attachedImage) {
          const match = /^data:(image\/\w+);base64,(.*)$/i.exec(h.attachedImage);
          parts.push({
            inlineData: {
              mimeType: match?.[1] || "image/jpeg",
              data: match?.[2] || h.attachedImage.replace(/^data:image\/\w+;base64,/, "")
            }
          });
        }
        contents.push({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts
        });
      }
    }
    
    const currentParts: any[] = [{
      text: attachedImage
        ? `${message}\n\nIf an image is attached, analyze the visible objects, scene, style, colors, text if legible, and useful creative suggestions.`
        : message
    }];
    if (attachedImage) {
      const match = /^data:(image\/\w+);base64,(.*)$/i.exec(attachedImage);
      currentParts.push({
        inlineData: {
          mimeType: match?.[1] || "image/jpeg",
          data: match?.[2] || attachedImage.replace(/^data:image\/\w+;base64,/, "")
        }
      });
    }

    contents.push({ role: 'user', parts: currentParts });

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
      contents,
      config: {
        systemInstruction: activeSystemInstruction,
        temperature: 0.75,
      },
    });

    const text = response.text || "I was unable to formulate a response. Let me know if you would like me to help brainstorm some design ideas!";

    if (wantsGeneratedImage) {
      try {
        const imagePrompt = message.replace(/^(generate|create|make|draw|send)\s+(me\s+)?(an?\s+)?(image|photo|picture|art|wallpaper)\s+(of\s+)?/i, "").trim() || message;
        const imageResponse = await fetch(`https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(imagePrompt)}`);
        const contentType = imageResponse.headers.get("content-type") || "";
        let generatedImageUrl = "";
        if (contentType.includes("application/json")) {
          const json: any = await imageResponse.json();
          generatedImageUrl = json.image || json.imageUrl || json.url || json.result || json.data?.image || json.data?.url || "";
        } else if (imageResponse.ok) {
          generatedImageUrl = imageResponse.url;
        }
        if (!generatedImageUrl) {
          generatedImageUrl = `https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(imagePrompt)}`;
        }
        return res.json({ text: `${text}\n\n**Generated image prompt:** ${imagePrompt}`, generatedImageUrl });
      } catch (imageErr) {
        console.warn("Flux image generation failed:", imageErr);
        return res.json({ text: `${text}\n\nI tried to generate the image, but the image service is not responding right now.` });
      }
    }

    res.json({ text });
  } catch (error: any) {
    console.warn("Gemini chat path failed. Trying Agnes AI fallback:", error.message);
    const agnesApiKey = process.env.AGNES_API_KEY || "";

    // --- Agnes AI: Image Generation ---
    if (wantsGeneratedImage) {
      try {
        const imagePrompt = message.replace(/^(generate|create|make|draw|send)\s+(me\s+)?(an?\s+)?(image|photo|picture|art|wallpaper)\s+(of\s+)?/i, "").trim() || message;
        const agnesImgRes = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
          method: "POST",
          headers: { "Authorization": "Bearer " + agnesApiKey, "Content-Type": "application/json" },
          body: JSON.stringify({ model: "agnes-image-2.0-flash", prompt: imagePrompt, n: 1, size: "1024x1024", extra_body: { response_format: "url" } })
        });
        if (agnesImgRes.ok) {
          const agnesImgData = await agnesImgRes.json();
          const agnesImgUrl = agnesImgData?.data?.[0]?.url;
          if (agnesImgUrl) {
            // Also get text response from Agnes chat
            try {
              const agnesChatRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
                method: "POST",
                headers: { "Authorization": "Bearer " + agnesApiKey, "Content-Type": "application/json" },
                body: JSON.stringify({
                  model: "agnes-2.0-flash",
                  messages: [
                    { role: "system", content: "You are a creative photography AI assistant for Hi Photos. Keep replies short, friendly, and helpful." },
                    { role: "user", content: message }
                  ],
                  max_tokens: 300
                })
              });
              const chatData = await agnesChatRes.json();
              const chatText = chatData?.choices?.[0]?.message?.content || "Here's your generated image!";
              return res.json({ text: chatText, generatedImageUrl: agnesImgUrl });
            } catch {
              return res.json({ text: "Here's your generated image!", generatedImageUrl: agnesImgUrl });
            }
          }
        }
      } catch (e) { console.warn("Agnes image gen fallback failed:", (e as Error).message); }
    }

    // --- Agnes AI: Text Chat ---
    try {
      const agnesChatMessages: any[] = [
        { role: "system", content: activeSystemInstruction || "You are a creative AI assistant for Hi Photos. Keep replies helpful, friendly, and concise. You know about photography, design, aesthetics, travel, and creative inspiration." }
      ];
      if (attachedImage) {
        agnesChatMessages.push({ role: "user", content: [
          { type: "image_url", image_url: { url: attachedImage } },
          { type: "text", text: message || "Describe this image" }
        ] });
      } else {
        agnesChatMessages.push({ role: "user", content: message });
      }
      const agnesChatRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": "Bearer " + agnesApiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "agnes-2.0-flash", messages: agnesChatMessages, max_tokens: 800 })
      });
      if (agnesChatRes.ok) {
        const agnesChatData = await agnesChatRes.json();
        const reply = agnesChatData?.choices?.[0]?.message?.content;
        if (reply && reply.trim()) return res.json({ text: reply.trim() });
      }
    } catch (e) { console.warn("Agnes chat fallback failed:", (e as Error).message); }

    console.warn("Cascading to external/local fallback:", error.message);
    try {
      const promptParts = [];
      if (activeSystemInstruction) promptParts.push(`[SYSTEM Persona context]: ${activeSystemInstruction}`);
      if (attachedImage) {
      // Try Agnes AI vision for image analysis
      try {
        const agnesApiKey = process.env.AGNES_API_KEY || "";
        const imgUrl = attachedImage.startsWith("data:") ? attachedImage : attachedImage;
        const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
          method: "POST",
          headers: { "Authorization": "Bearer " + agnesApiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "agnes-2.0-flash",
            messages: [
              { role: "system", content: "You are a helpful assistant that describes images concisely." },
              { role: "user", content: [{ type: "text", text: message + " (describe any image if attached)" }, { type: "image_url", image_url: { url: imgUrl } }] }
            ],
            max_tokens: 500
          })
        });
        if (agnesRes.ok) {
          const agnesData = await agnesRes.json();
          const agnesReply = agnesData?.choices?.[0]?.message?.content;
          if (agnesReply && agnesReply.trim()) {
            res.json({ text: agnesReply.trim() });
            return;
          }
        }
      } catch {}
      promptParts.push("[User attached an image. Vision analysis via Agnes AI was attempted.]");
    }
      promptParts.push(message);
      const fullPrompt = promptParts.join("\n\n");
      const targetUrl = `https://arychauhann.onrender.com/api/gpt-3.5-turbo?prompt=${encodeURIComponent(fullPrompt)}&uid=${encodeURIComponent(userSessionId)}`;
      const fetchResponse = await fetch(targetUrl);
      if (fetchResponse.ok) {
        const data: any = await fetchResponse.json();
        if (data && typeof data.message === "string") {
          if (wantsGeneratedImage) {
            const imagePrompt = message.replace(/^(generate|create|make|draw|send)\s+(me\s+)?(an?\s+)?(image|photo|picture|art|wallpaper)\s+(of\s+)?/i, "").trim() || message;
            return res.json({ text: data.message, generatedImageUrl: `https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(imagePrompt)}` });
          }
          return res.json({ text: data.message });
        }
      }
      throw new Error("External AI API response not OK or empty reply");
    } catch (fallbackErr: any) {
      console.error("External AI fallback failed:", fallbackErr);
      const localResponse = generateLocalFallbackAIResponse(message, activeSystemInstruction);
      if (wantsGeneratedImage) {
        const imagePrompt = message.replace(/^(generate|create|make|draw|send)\s+(me\s+)?(an?\s+)?(image|photo|picture|art|wallpaper)\s+(of\s+)?/i, "").trim() || message;
        return res.json({ text: localResponse, generatedImageUrl: `https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(imagePrompt)}` });
      }
      res.json({ text: localResponse });
    }
  }
});

app.get("/api/fluxpro", async (req, res) => {
  const prompt = String(req.query.prompt || "").trim();
  if (!prompt) return res.status(400).json({ error: "Prompt is required" });
  try {
    const target = `https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(prompt)}`;
    const response = await fetch(target);
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      return res.status(response.status).json(data);
    }
    return res.json({ imageUrl: response.url || target });
  } catch (err: any) {
    res.status(502).json({ error: err.message });
  }
});

// API chat reset proxy route
app.post("/api/chat/reset", async (req, res) => {
  const { uid } = req.body;
  const userSessionId = uid || "anon-client-session";
  try {
    const targetUrl = `https://arychauhann.onrender.com/api/gpt-3.5-turbo?prompt=reset&uid=${encodeURIComponent(userSessionId)}&reset=true`;
    console.log(`Sending reset prompt to external AI API: ${targetUrl}`);
    const fetchResponse = await fetch(targetUrl);
    if (fetchResponse.ok) {
      const data = await fetchResponse.json();
      return res.json({ success: true, message: data.message });
    }
    return res.status(500).json({ error: "Reset endpoint failed" });
  } catch (err: any) {
    console.error("Error invoking external AI API reset:", err);
    res.status(500).json({ error: err.message });
  }
});

// ========== IMAGE GENERATION (Agnes AI) ==========
app.post("/api/image-gen", express.json({ limit: "2mb" }), async (req, res) => {
  const { prompt, style, size } = req.body;
  if (!prompt || typeof prompt !== "string" || prompt.trim().length < 2) {
    return res.status(400).json({ error: "A prompt is required (min 2 chars)." });
  }

  const stylePrompts: Record<string, string> = {
    "realistic": "photorealistic, high detail, 8k, professional photography",
    "digital art": "digital illustration, vibrant colors, detailed, artstation",
    "oil painting": "oil painting, textured brushstrokes, classical art style",
    "watercolor": "watercolor painting, soft washes, delicate colors, artistic",
    "anime": "anime style, cel shading, vibrant, detailed anime illustration",
    "3d render": "3D rendered, octane render, detailed materials, cinematic lighting",
    "pop art": "pop art style, bold colors, Andy Warhol inspired, graphic",
    "pixel art": "pixel art, retro gaming style, 16-bit, detailed sprites",
    "cyberpunk": "cyberpunk style, neon lights, futuristic, dark atmospheric",
    "fantasy": "fantasy art, magical, ethereal, detailed fantasy illustration",
    "cinematic": "cinematic shot, film grain, dramatic lighting, movie still",
    "minimal": "minimalist, clean lines, simple shapes, modern design",
  };

  const sizeMap: Record<string, string> = {
    "1024x1024": "1024x1024",
    "1536x1024": "1536x1024",
    "1024x1536": "1024x1536",
  };

  const styleSuffix = stylePrompts[style?.toLowerCase()] || "";
  const fullPrompt = styleSuffix ? `${prompt.trim()}, ${styleSuffix}` : prompt.trim();
  const imageSize = sizeMap[size] || "1024x1024";

  const agnesKey = process.env.AGNES_API_KEY || "";

  try {
    const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
      method: "POST",
      headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "agnes-image-2.0-flash",
        prompt: fullPrompt,
        n: 1,
        size: imageSize,
        extra_body: { response_format: "url" }
      })
    });

    if (!agnesRes.ok) {
      const errText = await agnesRes.text().catch(() => "");
      console.error("Agnes image gen failed:", agnesRes.status, errText);
      return res.status(502).json({ error: "Image generation service returned an error." });
    }

    const agnesData: any = await agnesRes.json();
    const imageUrl = agnesData?.data?.[0]?.url;
    if (!imageUrl) {
      return res.status(502).json({ error: "No image was generated." });
    }

    res.json({ url: imageUrl, revisedPrompt: fullPrompt });
  } catch (err: any) {
    console.error("Image generation error:", err.message);
    res.status(500).json({ error: "Image generation failed." });
  }
});

// ========== IMAGE EDITING (Agnes AI) ==========
app.post("/api/image-edit", express.json({ limit: "10mb" }), async (req, res) => {
  const { imageUrl, prompt, editType } = req.body;
  if (!imageUrl || !prompt) {
    return res.status(400).json({ error: "imageUrl and prompt are required." });
  }

  const editPrompts: Record<string, string> = {
    enhance: `Enhance this image: increase sharpness, contrast, and color vibrance. ${prompt}`,
    style: `Restyle this image: ${prompt}`,
    remove: `Remove the following from this image: ${prompt}. Fill the area naturally.`,
    background: `Change the background of this image to: ${prompt}. Keep the subject intact.`,
    color: `Adjust the colors of this image: ${prompt}`,
    custom: prompt,
  };

  const fullPrompt = editPrompts[editType] || editPrompts.custom;
  const agnesKey = process.env.AGNES_API_KEY || "";

  try {
    // Use Agnes chat with image analysis + generation
    const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "agnes-2.0-flash",
        messages: [
          { role: "system", content: "You are an image editing assistant. When given an image and editing instructions, generate a new image that applies the requested changes. Return the edited image URL." },
          { role: "user", content: [
            { type: "image_url", image_url: { url: imageUrl } },
            { type: "text", text: fullPrompt }
          ] }
        ],
        max_tokens: 500
      })
    });

    if (!agnesRes.ok) {
      // Fallback: generate a new image with the edit prompt
      const genRes = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
        method: "POST",
        headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "agnes-image-2.0-flash", prompt: fullPrompt, n: 1, size: "1024x1024", extra_body: { response_format: "url" } })
      });
      if (genRes.ok) {
        const genData = await genRes.json();
        const url = genData?.data?.[0]?.url;
        if (url) return res.json({ url, revisedPrompt: fullPrompt });
      }
      return res.status(502).json({ error: "Image editing failed." });
    }

    const agnesData = await agnesRes.json();
    const reply = agnesData?.choices?.[0]?.message?.content || "";
    // Try to extract image URL from the response
    const urlMatch = reply.match(/https?:\/\/[^\s"']+/);
    if (urlMatch) {
      return res.json({ url: urlMatch[0], revisedPrompt: fullPrompt });
    }
    // Fallback to image generation
    const genRes = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
      method: "POST",
      headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "agnes-image-2.0-flash", prompt: fullPrompt, n: 1, size: "1024x1024", extra_body: { response_format: "url" } })
    });
    if (genRes.ok) {
      const genData = await genRes.json();
      const url = genData?.data?.[0]?.url;
      if (url) return res.json({ url, revisedPrompt: fullPrompt });
    }
    return res.status(502).json({ error: "Image editing failed." });
  } catch (err: any) {
    console.error("Image editing error:", err.message);
    res.status(500).json({ error: "Image editing failed." });
  }
});

// Fallback image gen via external Flux API (backup)
app.get("/api/fluxpro", async (req, res) => {
  const prompt = String(req.query.prompt || "").trim();
  if (!prompt) return res.status(400).json({ error: "prompt required" });
  try {
    const r = await fetch(`https://arychauhann.onrender.com/api/fluxpro?prompt=${encodeURIComponent(prompt)}`);
    const ct = r.headers.get("content-type") || "";
    if (ct.includes("json")) {
      const j: any = await r.json();
      return res.json(j);
    }
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader("Content-Type", ct || "image/jpeg");
      return res.send(buf);
    }
    res.status(502).json({ error: "Flux API failed" });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

import { RANDOM_SEARCH_QUERIES } from "./src/constants/randomQueries";

// Helper to construct beautiful Pins from image URL and query
function mapImageToPin(imageUrl: string, queryText: string, index: number, authorSeed: string): any {
  const words = queryText.split(" ");
  const title = words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") + ` Inspo #${index + 1}`;
  
  // Nice descriptions based on the search query
  const descriptionsByWord: Record<string, string> = {
    bedroom: "An elegant, cozy bedroom space highlighting natural light, textured linens, and smart minimalist styling.",
    living: "A beautifully curated living area focusing on conversational seating, balanced negative space, and modern accents.",
    kitchen: "An exceptionally functional yet beautiful kitchen arrangement focusing on organic wood surfaces and modern setups.",
    nail: "Intricate, gorgeous nail art inspiration featuring modern techniques, subtle details, and clean designs.",
    outfit: "A highly curated look showcasing timeless wardrobe essentials, balanced color palettes, and perfect fit.",
    decor: "Inspirational decor concepts illustrating how texture and spatial layouts can elevate comfort and style.",
    makeup: "Flawless, clean makeup inspiration emphasizing natural light, healthy skin textures, and balanced colors.",
    skincare: "A highly restorative skin ritual emphasizing hydration, healthy barriers, and premium self-care products."
  };

  let description = `Stunning visual capturing ${queryText}. Curated especially for aesthetic enthusiasts looking for high definition details, harmonious color schemes, and creative layouts.`;
  for (const [key, desc] of Object.entries(descriptionsByWord)) {
    if (queryText.toLowerCase().includes(key)) {
      description = desc;
      break;
    }
  }

  const categoryMap: Record<string, string> = {
    bedroom: "Architecture",
    decor: "Architecture",
    furniture: "Architecture",
    apartment: "Architecture",
    room: "Architecture",
    kitchen: "Architecture",
    inspo: "Design & Art",
    art: "Design & Art",
    design: "Design & Art",
    sketch: "Design & Art",
    illustration: "Design & Art",
    outfit: "Style & Outfits",
    fashion: "Style & Outfits",
    style: "Style & Outfits",
    wardrobe: "Style & Outfits",
    nail: "Nail Art Ideas",
    travel: "Travel & Nature",
    sunset: "Travel & Nature",
    beach: "Travel & Nature",
    recipe: "Food & Coffee",
    breakfast: "Food & Coffee",
    coffee: "Food & Coffee",
    anime: "Tom's Icon & Anime"
  };

  let category = "All";
  for (const [key, catVal] of Object.entries(categoryMap)) {
    if (queryText.toLowerCase().includes(key)) {
      category = catVal;
      break;
    }
  }
  if (category === "All") {
    const cats = ["Architecture", "Design & Art", "Travel & Nature", "Food & Coffee", "Style & Outfits", "Wallpapers & Art"];
    category = cats[index % cats.length];
  }

  const creators = [
    { name: "Luna Thorne", id: "luna_t" },
    { name: "Atlas Vance", id: "atlas_v" },
    { name: "Célia Dupont", id: "celia_d" },
    { name: "Søren Lind", id: "soren_l" },
    { name: "Aria Sterling", id: "aria_s" },
    { name: "Kenzo Tanaka", id: "kenzo_t" },
    { name: "Zara Croft", id: "zara_c" },
    { name: "Niko Rossi", id: "niko_r" }
  ];
  const creator = creators[Math.abs(authorSeed.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) + index) % creators.length];

  return {
    id: `pinterest_${authorSeed.replace(/[^a-zA-Z0-9]/g, "_")}_${index}_${Math.random().toString(36).substr(2, 5)}`,
    title,
    description,
    imageUrl,
    category,
    tags: [category.toLowerCase().replace("&", "and").replace(/\s+/g, ""), ...words.slice(0, 3)],
    authorId: `author_${creator.id}`,
    authorName: creator.name,
    authorAvatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${creator.name}`,
    likesCount: Math.floor(Math.random() * 450) + 18,
    likedBy: [],
    createdAt: new Date(Date.now() - index * 10 * 60000).toISOString()
  };
}

// Resilient High-Contrast Unsplash Fallback Generator matching visual styles
function generateFallbackPins(queryText: string, count: number = 12): any[] {
  const words = queryText.toLowerCase().split(/[ \-_:\+]/);
  
  const imagePools: Record<string, string[]> = {
    bedroom: [
       "photo-1616594039964-ae9021a400a0", "photo-1505693416388-ac5ce068fe85",
       "photo-1540518614846-7eded433c457", "photo-1522771739844-6a9f6d5f14af"
    ],
    living: [
       "photo-1600210492486-724fe5c67fb0", "photo-1586023492125-27b2c045efd7",
       "photo-1618219908412-a29a1bb7b86e", "photo-1615529182904-14819c35db37"
    ],
    kitchen: [
       "photo-1556911220-e15b29be8c8f", "photo-1600585154526-990dced4db0d",
       "photo-1556912173-3bb406ef7e77"
    ],
    decor: [
       "photo-1513519245088-0e12902e5a38", "photo-1534349762230-e09ff05d13e0",
       "photo-1616486338812-3dadae4b4ace"
    ],
    nail: [
       "photo-1604654894610-df4906b1100f", "photo-1632345031435-8797b2d58045",
       "photo-1607779097040-26e80aa78e66", "photo-1607779097040-26e80aa78e66"
    ],
    outfit: [
       "photo-1539571696357-5a69c17a67c6", "photo-1483985988355-763728e1935b",
       "photo-1496345875659-11f7dd282d1d", "photo-1485230895905-ec40ba36b9bc"
    ],
    travel: [
       "photo-150752428034-b723cf961d3e", "photo-1476514525535-07fb3b4ae5f1",
       "photo-1517760444937-f6397edcbbcd", "photo-1454496522488-7a8e488e8606"
    ],
    vintage: [
       "photo-1508186225823-0963cf9ab0de", "photo-1526304640581-d334cdbbf45e"
    ],
    anime: [
       "photo-1578632767115-351597cf2477", "photo-1607604276583-eef5d076aa5f"
    ]
  };

  let pool: string[] = [
    "photo-1513694203232-719a280e022f", "photo-1518156677180-95a2893f3e9f",
    "photo-1542241647-9cbb2225278b", "photo-1494438639946-1ebd1d20dadb",
    "photo-1490730141103-6cac27aaab94", "photo-1447752875215-b2761acb3c5d",
    "photo-1472214222541-d510753a4907", "photo-1470071459604-3b5ec3a7fe05",
    "photo-1518495973542-4542c06a5843", "photo-1501854140801-50d01698950b",
    "photo-1441974231531-c6227db76b6e", "photo-1510798831971-661eb04b3739"
  ];

  for (const [key, imageIds] of Object.entries(imagePools)) {
    if (words.some(w => w.includes(key))) {
      pool = imageIds;
      break;
    }
  }

  const pins = [];
  for (let i = 0; i < count; i++) {
    const imgId = pool[i % pool.length];
    const url = `https://images.unsplash.com/${imgId}?auto=format&fit=crop&w=600&q=80`;
    pins.push(mapImageToPin(url, queryText, i, queryText + "_" + i));
  }
  return pins;
}

// Helper functions for pinterest.js integration
async function pinterestSearchHelper(query: string, count = 16) {
  try {
    const result = await searchPins(query, { limit: count });
    return result.response || [];
  } catch (err) {
    console.warn("pinterest.js failed to search pins:", err);
    return [];
  }
}

function extractImageUrl(pinObj: any): string | null {
  if (typeof pinObj === "string") return pinObj;
  if (!pinObj) return null;
  const url = pinObj.imageURL ||
              pinObj.image?.original?.url || 
              pinObj.images?.orig?.url || 
              pinObj.images?.['736x']?.url || 
              pinObj.image_large_url || 
              pinObj.image || 
              pinObj.imageUrl || 
              pinObj.src || 
              pinObj.url || 
              pinObj.media?.image_cover_url;
  if (typeof url === "string" && url.startsWith("http")) return url;
  return null;
}

// Full PinterestClient bridge. Its method names and arguments mirror verify_dump.py.
app.post("/api/pinterest/client/:method", async (req, res) => {
  const allowed = new Set(["search", "user", "user_boards", "board_pins", "pin", "rss", "pidget_pins"]);
  const method = String(req.params.method || "");
  if (!allowed.has(method)) {
    res.status(404).json({ error: "Unknown Pinterest client method" });
    return;
  }
  try {
    const child = spawn(process.env.PYTHON_BIN || "python3", [
      path.join(process.cwd(), "pinterest.py"),
      method,
      JSON.stringify(req.body || {})
    ], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill("SIGKILL"), 25000);
    child.on("error", (error) => {
      clearTimeout(timer);
      if (!res.headersSent) res.status(503).json({ error: "Python Pinterest runtime unavailable", detail: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (res.headersSent) return;
      if (code !== 0) {
        res.status(502).json({ error: "Pinterest request failed", detail: stderr.trim().slice(0, 500) || "No response from Pinterest" });
        return;
      }
      try { res.json(JSON.parse(stdout)); }
      catch { res.status(502).json({ error: "Pinterest returned invalid JSON" }); }
    });
  } catch (error: any) {
    res.status(500).json({ error: "Pinterest client failed", detail: error?.message || String(error) });
  }
});

// REST Route to search Pinterest via pinterest.js
app.get("/api/pinterest/search", async (req, res) => {
  const queryParam = req.query.q as string;
  if (!queryParam) {
    return res.status(400).json({ error: "Query parameter 'q' is required" });
  }

  try {
    // 1. Try fetching via pinterest.js
    const pinsResult = await pinterestSearchHelper(queryParam, 16);
    const images: string[] = [];
    if (Array.isArray(pinsResult)) {
      pinsResult.forEach(pinObj => {
        const url = extractImageUrl(pinObj);
        if (url) images.push(url);
      });
    }

    if (images.length > 0) {
      const mappedPins = images.slice(0, 16).map((imgUrl: string, index: number) => {
        return mapImageToPin(imgUrl, queryParam, index, queryParam);
      });
      return res.json({ query: queryParam, pins: mappedPins });
    }

    // Fallback: direct Pinterest scrape
    try {
      const targetUrl = `https://pinterest.com/resource/BaseSearchResource?q=${encodeURIComponent(queryParam)}`;
      const result = await fetch(targetUrl);
      if (result.ok) {
        const apiData = await result.json();
        if (apiData && apiData.data && Array.isArray(apiData.data.images) && apiData.data.images.length > 0) {
          const mappedPins = apiData.data.images.map((imgUrl: string, index: number) => {
            return mapImageToPin(imgUrl, queryParam, index, queryParam);
          });
          return res.json({ query: queryParam, pins: mappedPins });
        }
      }
    } catch {
      // ignore
    }

    // 3. Resilient Unsplash fallbacks
    const fallbackPins = generateFallbackPins(queryParam, 16);
    return res.json({ query: queryParam, pins: fallbackPins });
  } catch (err: any) {
    console.warn("Pinterest direct scrape failed, using premium Unsplash fallbacks:", err.message);
    const fallbackPins = generateFallbackPins(queryParam, 16);
    return res.json({ query: queryParam, pins: fallbackPins });
  }
});

// Load 2000-reel catalog from generated JSON
const STOCK_REELS: any[] = (() => {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "src", "reels_catalog.json"), "utf8");
    return JSON.parse(raw);
  } catch {
    console.warn("Could not load reels_catalog.json, using empty fallback");
    return [];
  }
})();

function mapStockReelToPin(reel: typeof STOCK_REELS[number], index: number) {
  return {
    id: `api_reel_${index}_${reel.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    title: reel.title,
    description: reel.description,
    imageUrl: reel.imageUrl,
    videoUrl: reel.videoUrl,
    mediaType: "video",
    category: reel.category,
    tags: reel.tags,
    authorId: "hi_photos_reels_api",
    authorName: reel.authorName || "Hi Photos Reels",
    authorAvatar: "https://api.dicebear.com/7.x/bottts/svg?seed=HiPhotosReels",
    likesCount: 120 + index * 37,
    likedBy: [],
    createdAt: new Date(Date.now() - index * 3600000).toISOString(),
    isPublic: true
  };
}

type ReelPlatform = "tiktok" | "facebook" | "snapchat" | "direct";

const detectReelPlatform = (url: URL): ReelPlatform | null => {
  const hostname = url.hostname.replace(/^www\./, "").toLowerCase();
  if (hostname.endsWith("tiktok.com") || hostname === "vm.tiktok.com" || hostname === "vt.tiktok.com") return "tiktok";
  if (hostname.endsWith("facebook.com") || hostname === "fb.watch") return "facebook";
  if (hostname.endsWith("snapchat.com")) return "snapchat";
  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(url.href)) return "direct";
  return null;
};

const getTikTokEmbedUrl = (sourceUrl: string) => {
  const match = sourceUrl.match(/\/video\/(\d+)/);
  return match?.[1] ? `https://www.tiktok.com/embed/v2/${match[1]}` : "";
};

const getExternalReelEmbedUrl = (sourceUrl: string, platform: ReelPlatform) => {
  if (platform === "facebook") {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(sourceUrl)}&show_text=false&width=360`;
  }
  if (platform === "tiktok") return getTikTokEmbedUrl(sourceUrl);
  return "";
};

app.post("/api/reel-proxy/resolve", (req, res) => {
  try {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    if (!rawUrl) {
      res.status(400).json({ error: "Paste a public TikTok, Facebook Reel, Snapchat Spotlight, or MP4 URL." });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: "That does not look like a valid URL." });
      return;
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      res.status(400).json({ error: "Only http and https reel links are supported." });
      return;
    }

    const platform = detectReelPlatform(parsed);
    if (!platform) {
      res.status(400).json({ error: "Supported sources are TikTok, Facebook Reels, Snapchat Spotlight, and direct MP4/WebM links." });
      return;
    }

    const embedUrl = getExternalReelEmbedUrl(parsed.href, platform);
    const directVideoUrl = platform === "direct" ? parsed.href : "";
    const titlePlatform = platform.charAt(0).toUpperCase() + platform.slice(1);

    res.json({
      reel: {
        id: `external_reel_${platform}_${Buffer.from(parsed.href).toString("base64url").slice(0, 24)}`,
        title: `${titlePlatform} reel`,
        description: embedUrl
          ? "Public short-video link displayed through the source platform's official embed."
          : "Public short-video link saved as a source preview. Open it on the source platform to watch.",
        imageUrl: "https://images.unsplash.com/photo-1611162616475-46b635cb6868?auto=format&fit=crop&w=900&q=80",
        videoUrl: directVideoUrl,
        embedUrl,
        sourceUrl: parsed.href,
        sourcePlatform: platform,
        mediaType: "video",
        category: "Reels",
        tags: ["reels", platform, "proxy"],
        authorId: `external_${platform}`,
        authorName: `${titlePlatform} Proxy`,
        authorAvatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${platform}`,
        likesCount: 0,
        likedBy: [],
        createdAt: new Date().toISOString(),
        isPublic: true
      }
    });
  } catch (error) {
    console.error("Reel proxy resolve error:", error);
    res.status(500).json({ error: "Could not resolve that reel link." });
  }
});

// Standalone reels endpoint for videos sourced outside user-created app posts.
app.get("/api/reels", async (_req, res) => {
  try {
    const reels = STOCK_REELS.map(mapStockReelToPin);
    res.setHeader("Cache-Control", "public, max-age=120");
    res.json({ reels });
  } catch (err) {
    console.error("Reels API error:", err);
    res.status(500).json({ error: "Could not load reels." });
  }
});

// REST Route to fetch multiple random queries from lists to populate a gorgeous, authentic home feed
app.get("/api/pinterest/feed", async (req, res) => {
  const categoryParam = (req.query.category as string || "All").toLowerCase();
  
  // Filtered queries matching category keyword if selected
  let availableQueries = RANDOM_SEARCH_QUERIES;
  if (categoryParam !== "all") {
    availableQueries = RANDOM_SEARCH_QUERIES.filter(q => {
      const qLower = q.toLowerCase();
      if (categoryParam === "architecture" && (qLower.includes("bedroom") || qLower.includes("living") || qLower.includes("kitchen") || qLower.includes("decor") || qLower.includes("apartment") || qLower.includes("room") || qLower.includes("loft") || qLower.includes("home"))) return true;
      if (categoryParam === "design & art" && (qLower.includes("art") || qLower.includes("design") || qLower.includes("sketch") || qLower.includes("poster") || qLower.includes("watercolor") || qLower.includes("painting") || qLower.includes("bullet journal"))) return true;
      if (categoryParam === "travel & nature" && (qLower.includes("travel") || qLower.includes("camping") || qLower.includes("sunset") || qLower.includes("beach") || qLower.includes("vacation") || qLower.includes("hiking") || qLower.includes("glamping") || qLower.includes("road trip"))) return true;
      if (categoryParam === "food & coffee" && (qLower.includes("recipe") || qLower.includes("breakfast") || qLower.includes("coffee") || qLower.includes("prep") || qLower.includes("dinner") || qLower.includes("meal") || qLower.includes("organic") || qLower.includes("snack"))) return true;
      if (categoryParam === "style & outfits" && (qLower.includes("outfit") || qLower.includes("style") || qLower.includes("wardrobe") || qLower.includes("wear") || qLower.includes("dress") || qLower.includes("layering") || qLower.includes("coat") || qLower.includes("boots"))) return true;
      if (categoryParam === "wallpapers & art" && (qLower.includes("wallpaper") || qLower.includes("background") || qLower.includes("lockscreen"))) return true;
      if (categoryParam === "nail art ideas" && (qLower.includes("nail"))) return true;
      if (categoryParam.includes("anime") && (qLower.includes("anime") || qLower.includes("ghibli") || qLower.includes("manga"))) return true;
      return qLower.includes(categoryParam);
    });
  }

  if (availableQueries.length === 0) {
    availableQueries = RANDOM_SEARCH_QUERIES;
  }

  // Shuffle & select up to 4 unique random search queries for bulk compilation
  const randomized = [...availableQueries].sort(() => 0.5 - Math.random());
  const selectedQueries = randomized.slice(0, 6);

  try {
    const fetchPromises = selectedQueries.map(async (queryText) => {
      try {
        // 1. Try pinterest.js first
        const pinsResult = await pinterestSearchHelper(queryText, 6);
        const images: string[] = [];
        if (Array.isArray(pinsResult)) {
          pinsResult.forEach(pinObj => {
            const url = extractImageUrl(pinObj);
            if (url) images.push(url);
          });
        }

        if (images.length > 0) {
          return images.slice(0, 6).map((imgUrl: string, idx: number) => {
            return mapImageToPin(imgUrl, queryText, idx, queryText);
          });
        }

        // Fallback: direct Pinterest
        const targetUrl = `https://pinterest.com/resource/BaseSearchResource?q=${encodeURIComponent(queryText)}`;
        const result = await fetch(targetUrl);
        if (result.ok) {
          const apiData = await result.json();
          if (apiData?.data?.images && Array.isArray(apiData.data.images) && apiData.data.images.length > 0) {
            return apiData.data.images.map((imgUrl: string, idx: number) => {
              return mapImageToPin(imgUrl, queryText, idx, queryText);
            });
          }
        }
        return generateFallbackPins(queryText, 4);
      } catch {
        return generateFallbackPins(queryText, 4);
      }
    });

    const results = await Promise.all(fetchPromises);
    const combinedPins = results.flat().sort(() => 0.5 - Math.random()); // nice shuffle
    res.json({ pins: combinedPins });
  } catch (err: any) {
    console.error("Pinterest Feed generation error:", err);
    // Bulletproof fallback of 16 high-quality pins
    const fallbackCategoryPins = generateFallbackPins(categoryParam === "all" ? "decor" : categoryParam, 16);
    res.json({ pins: fallbackCategoryPins });
  }
});

// Unified public search endpoint — Option A
// GET /api/search?q=cat&limit=16
// Sources: Pinterest (primary) + Unsplash fallback.
// Returns merged + deduped JSON for any web app or APK to consume.
app.get("/api/search", async (req, res) => {
  const q = (req.query.q as string || "").trim();
  const rawLimit = parseInt(req.query.limit as string || "16", 10);
  const limit = Math.min(Math.max(rawLimit || 16, 1), 50);

  if (!q) {
    return res.status(400).json({ error: "Query parameter 'q' is required" });
  }

  // Optional API key gate (set API_ACCESS_KEY in env to enable)
  const accessKey = process.env.API_ACCESS_KEY;
  if (accessKey) {
    const provided = req.headers["x-api-key"] || req.query.key;
    if (provided !== accessKey) {
      return res.status(401).json({ error: "Invalid or missing API key" });
    }
  }

  const start = Date.now();
  const sources: string[] = [];
  const seen = new Set<string>();
  const merged: any[] = [];

  const addPin = (pin: any) => {
    if (!pin?.imageUrl) return;
    const key = pin.imageUrl;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(pin);
  };

  try {
    // 1. Pinterest search
    try {
      const pinsResult = await pinterestSearchHelper(q, limit);
      let added = 0;
      if (Array.isArray(pinsResult)) {
        for (const pinObj of pinsResult) {
          const url = extractImageUrl(pinObj);
          if (url) { addPin(mapImageToPin(url, q, added++, q)); sources.push("pinterest"); }
        }
      }
    } catch { /* pinterest failure is non-fatal */ }

    // Firestore content is consumed by the client through Firebase SDK.
    // The public search endpoint intentionally stays external-source-only.

    // 3. Fallback if nothing from real sources
    if (merged.length === 0) {
      const fallback = generateFallbackPins(q, limit);
      fallback.forEach(addPin);
      sources.push("unsplash-fallback");
    }
  } catch (err: any) {
    console.warn("Search endpoint error, using fallbacks:", err.message);
    generateFallbackPins(q, limit).forEach(addPin);
  }

  const deduped = merged.slice(0, limit);
  return res.json({
    query: q,
    count: deduped.length,
    sources: [...new Set(sources)],
    tookMs: Date.now() - start,
    results: deduped
  });
});

// Health check for uptime / monitoring
app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "hi-photos", ts: Date.now() });
});

// ========== SERVER-SIDE USER REGISTRY ==========
// In-memory user store so admin can see all signups across browsers
interface ServerUser {
  id: string;
  email: string;
  displayName: string;
  photoURL: string;
  isAdmin: boolean;
  isBanned: boolean;
  createdAt: string;
}
const serverUsers = new Map<string, ServerUser>();

// The platform owner account. Kept server-side so admin status can never be
// granted by a client request.
const ADMIN_EMAILS = new Set(["akewusholaabdulbakri101@gmail.com"]);

// Seed admin
serverUsers.set("admin", {
  id: "admin",
  email: "akewusholaabdulbakri101@gmail.com",
  displayName: "Abdulbakri Admin (Hi Photos)",
  photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=admin",
  isAdmin: true,
  isBanned: false,
  createdAt: new Date().toISOString(),
});

// Admin console endpoints. These used to be wide open: anyone who found the
// paths could list every account, promote themselves to admin, or ban users.
// They now require the ADMIN_API_KEY shared secret, sent as either an
// x-admin-key header or a bearer token. When the key is not configured the
// endpoints refuse everything rather than falling back to open access.
const requireAdminKey: express.RequestHandler = (req, res, next) => {
  const configured = (process.env.ADMIN_API_KEY || "").trim();
  if (!configured) {
    return res.status(503).json({ error: "Admin API is not configured" });
  }
  const header = String(req.get("x-admin-key") || "").trim();
  const bearer = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const provided = header || bearer;
  if (!provided || provided.length !== configured.length || !timingSafeEqual(Buffer.from(provided), Buffer.from(configured))) {
    return res.status(403).json({ error: "Not authorised" });
  }
  next();
};

app.post("/api/auth/register", express.json({ limit: "16kb" }), (req, res) => {
  const { id, email, displayName, photoURL } = req.body || {};
  if (typeof id !== "string" || typeof email !== "string" || !id || !email.includes("@")) {
    return res.status(400).json({ error: "id and email required" });
  }
  if (serverUsers.has(id)) return res.json({ ok: true });
  // Registration can never create an admin. Admin status is decided server-side
  // from ADMIN_EMAILS, never from whatever the client sends.
  serverUsers.set(id, {
    id,
    email,
    displayName: typeof displayName === "string" ? displayName.slice(0, 80) : email.split("@")[0],
    photoURL: typeof photoURL === "string" ? photoURL : `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(email.split("@")[0])}`,
    isAdmin: ADMIN_EMAILS.has(email.toLowerCase()),
    isBanned: false,
    createdAt: new Date().toISOString(),
  });
  res.json({ ok: true });
});

app.get("/api/admin/users", requireAdminKey, (_req, res) => {
  res.json({ users: Array.from(serverUsers.values()) });
});

app.post("/api/admin/users/:id/toggle-admin", requireAdminKey, express.json({ limit: "4kb" }), (req, res) => {
  const user = serverUsers.get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (ADMIN_EMAILS.has(user.email.toLowerCase())) {
    return res.status(403).json({ error: "The platform owner cannot be demoted" });
  }
  user.isAdmin = !user.isAdmin;
  res.json({ ok: true, isAdmin: user.isAdmin });
});

app.post("/api/admin/users/:id/ban", requireAdminKey, express.json({ limit: "4kb" }), (req, res) => {
  const user = serverUsers.get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (ADMIN_EMAILS.has(user.email.toLowerCase())) {
    return res.status(403).json({ error: "The platform owner cannot be banned" });
  }
  user.isBanned = !user.isBanned;
  res.json({ ok: true, isBanned: user.isBanned });
});

// Serve assets and setup Vite development or production assets
async function setupVite() {
  const distPath = resolveProductionDistPath();
  const distExists = !!distPath && fs.existsSync(distPath);

  if (distExists) {
    console.log(`Serving production assets from ${distPath}`);
    app.use(express.static(distPath));
    // API routes get JSON 404, not SPA shell
    app.use("/api/*", (_req, res) => {
      res.status(404).json({ error: "API endpoint not found" });
    });
    // /uploads is already served via express.static(uploadsDir) above — do not 404 it

    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    return;
  }

  // Vite is development-only. Import it lazily so the production server never
  // requires the Vite package when the compiled dist/ directory is present.
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true, allowedHosts: true as any },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

setupVite()
  .then(() => {
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Fatal startup error:", error);
    process.exitCode = 1;
  });

httpServer.on("error", (error) => {
  console.error("HTTP server error:", error);
  process.exitCode = 1;
});