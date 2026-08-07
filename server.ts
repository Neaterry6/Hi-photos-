import express from "express";
import fs from "fs";
import path from "path";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { spawn } from "child_process";
import type { IncomingMessage } from "http";
import type { Socket } from "net";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

dotenv.config();

import { searchPins } from "./pinterest_module";

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3000;
const serverDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();

function resolveProductionDistPath() {
  const candidates = [
    serverDir,
    path.join(process.cwd(), "dist"),
  ];

  const distPath = candidates.find((candidate) => {
    return fs.existsSync(path.join(candidate, "index.html"));
  });

  return distPath || candidates[0];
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

const runFfmpeg = (inputPath: string, outputPath: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-i", inputPath,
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
    ];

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

app.post("/api/uploads", express.raw({ type: "*/*", limit: process.env.UPLOAD_BODY_LIMIT || "500mb" }), async (req, res) => {
  try {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
    if (!body.length) {
      res.status(400).json({ error: "No upload body received." });
      return;
    }

    const originalName = typeof req.headers["x-file-name"] === "string" ? decodeURIComponent(req.headers["x-file-name"]) : "media";
    const contentType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "application/octet-stream";
    const ext = extensionFromFile(originalName, contentType);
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

app.use("/uploads", express.static(uploadsDir, {
  maxAge: "30d",
  immutable: true
}));

app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "200mb" }));

// Trust proxy for Railway (required by express-rate-limit when behind a proxy)
app.set('trust proxy', 1);

// Security headers
app.use(helmet({
  contentSecurityPolicy: false, // Disabled because we load images/styles from many CDNs
  crossOriginEmbedderPolicy: false,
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
    const agnesKey = process.env.AGNES_API_KEY || "sk-xXnSB786FgMbtOCXG79ykGyc8rAoLn5UKq32v6xZTF4ebjQi";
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

app.post("/api/reverse-image-search", express.json({ limit: "10mb" }), async (req, res) => {
  try {
    const { image } = req.body;
    if (!image) { res.status(400).json({ error: "Missing image data" }); return; }
    let imgUrl = image;
    if (image.startsWith("data:")) {
      const apiKey = process.env.VITE_IMGBB_API_KEY || "";
      const b64 = image.split(",")[1];
      if (!apiKey) { res.status(500).json({ error: "IMGBB API key not configured" }); return; }
      const body = new URLSearchParams(); body.set("key", apiKey); body.set("image", b64);
      const upRes = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body });
      const upData = await upRes.json();
      if (upData?.data?.url) imgUrl = upData.data.url;
    }
    const agnesKey = process.env.AGNES_API_KEY || "sk-xXnSB786FgMbtOCXG79ykGyc8rAoLn5UKq32v6xZTF4ebjQi";
    const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "agnes-2.0-flash",
        messages: [{ role: "user", content: [{ type: "text", text: "Describe this image in 5 search keywords. Format: kw1, kw2, kw3, kw4, kw5" }, { type: "image_url", image_url: { url: imgUrl } }] }],
        max_tokens: 100, temperature: 0.1
      })
    });
    let keywords = "";
    if (agnesRes.ok) {
      const ad = await agnesRes.json();
      keywords = (ad?.choices?.[0]?.message?.content || ad?.choices?.[0]?.message?.reasoning_content || "").replace(/[^a-zA-Z0-9,\s]/g, "").trim();
    }
    const sq = keywords || "similar image visual search";
    let pins: any[] = [];
    try {
      const result = await pinterestSearchHelper(sq.split(",")[0].trim(), 12);
      if (Array.isArray(result)) {
        pins = result.map((pin: any, i: number) => ({
          id: "rev_" + i, title: pin.title || "Match " + (i + 1),
          imageUrl: extractImageUrl(pin) || (pin.images?.orig?.url || pin.images?.original?.url || ""),
          category: "search"
        }));
      }
    } catch { console.warn("Pinterest search fallback for reverse search"); }
    res.json({ query: sq, pins, analyzedUrl: imgUrl });
  } catch (e) { console.error("Rev search error:", e); res.status(500).json({ error: "Search failed" }); }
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
    console.warn("Gemini chat path failed. Trying Agnes AI:", error.message);
    // Try Agnes AI for image generation if the message asks for an image
    if (message.toLowerCase().includes("generate") || message.toLowerCase().includes("create") || message.toLowerCase().includes("draw") || message.toLowerCase().includes("imagine") || message.toLowerCase().includes("make an image") || message.toLowerCase().includes("picture")) {
      try {
        const agnesApiKey = process.env.AGNES_API_KEY || "sk-xXnSB786FgMbtOCXG79ykGyc8rAoLn5UKq32v6xZTF4ebjQi";
        const agnesRes = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
          method: "POST",
          headers: { "Authorization": "Bearer " + agnesApiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "agnes-image-2.0-flash",
            prompt: message.replace(/generate|create|draw|imagine|make an image|picture/gi, "").trim() || message,
            n: 1,
            size: "1024x1024",
            extra_body: { response_format: "url" }
          })
        });
        if (agnesRes.ok) {
          const agnesData = await agnesRes.json();
          const agnesUrl = agnesData?.data?.[0]?.url;
          if (agnesUrl) {
            res.json({ text: "Here's an image generated with Agnes AI!", generatedImageUrl: agnesUrl });
            return;
          }
        }
      } catch {}
    }
    console.warn("Cascading to external/local fallback:", error.message);
    try {
      const promptParts = [];
      if (activeSystemInstruction) promptParts.push(`[SYSTEM Persona context]: ${activeSystemInstruction}`);
      if (attachedImage) {
      // Try Agnes AI vision for image analysis
      try {
        const agnesApiKey = process.env.AGNES_API_KEY || "sk-xXnSB786FgMbtOCXG79ykGyc8rAoLn5UKq32v6xZTF4ebjQi";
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


const STOCK_REELS = [
  {
    title: "Golden hour fashion reel",
    description: "Fast vertical style inspiration from the Hi Photos reels API.",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    imageUrl: "https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&w=900&q=80",
    category: "Style & Outfits",
    tags: ["reels", "style", "fashion"]
  },
  {
    title: "Nature motion mood",
    description: "Relaxing short-form visual inspiration for the reels page.",
    videoUrl: "https://media.w3.org/2010/05/sintel/trailer.mp4",
    imageUrl: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80",
    category: "Travel & Nature",
    tags: ["reels", "nature", "cinematic"]
  },
  {
    title: "Studio detail reel",
    description: "A clean design reel supplied by the standalone reels endpoint.",
    videoUrl: "https://media.w3.org/2010/05/bunny/trailer.mp4",
    imageUrl: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=900&q=80",
    category: "Design & Art",
    tags: ["reels", "design", "studio"]
  }
];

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
    authorName: "Hi Photos Reels",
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
// Sources: Pinterest (primary) + Supabase posts table (if configured) + Unsplash fallback.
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

    // 2. Supabase posts table (if configured)
    const supabaseTable = process.env.SUPABASE_TABLE;
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const supabaseAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (supabaseTable && supabaseUrl && supabaseAnon) {
      try {
        const r = await fetch(`${supabaseUrl}/rest/v1/${supabaseTable}?select=*&limit=${limit}`, {
          headers: { apikey: supabaseAnon, Authorization: `Bearer ${supabaseAnon}` }
        });
        if (r.ok) {
          const rows = await r.json();
          if (Array.isArray(rows)) {
            for (const row of rows) {
              const img = row?.imageUrl || row?.image_url || row?.url || row?.image;
              if (typeof img === "string" && img.startsWith("http")) {
                addPin({
                  id: `supabase_${row?.id || Math.random().toString(36).slice(2)}`,
                  title: row?.title || q,
                  description: row?.description || "",
                  imageUrl: img,
                  category: row?.category || "All",
                  tags: row?.tags || [],
                  authorName: row?.authorName || "Hi Photos",
                  authorAvatar: row?.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${row?.authorName || "hi"}`,
                  likesCount: row?.likesCount || 0,
                  likedBy: [],
                  createdAt: row?.createdAt || new Date().toISOString()
                });
                sources.push("supabase");
              }
            }
          }
        }
      } catch { /* supabase failure is non-fatal */ }
    }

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

// Serve assets and setup Vite development or production assets
async function setupVite() {
  const distPath = resolveProductionDistPath();
  const distExists = fs.existsSync(distPath);

  if (distExists) {
    const distPath = resolveProductionDistPath();
    console.log(`Serving production assets from ${distPath}`);
    app.use(express.static(distPath));
    // API routes get JSON 404, not SPA shell
    app.use("/api/*", (_req, res) => {
      res.status(404).json({ error: "API endpoint not found" });
    });
    app.use("/uploads/*", (_req, res) => {
      res.status(404).json({ error: "Upload not found" });
    });

    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    return;
  }

  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

setupVite().then(() => {
  httpServer.listen((process.env.PORT || 3000) as number, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
});
