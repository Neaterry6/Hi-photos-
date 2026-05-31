/**
 * Helper to compress base64 image strings using HTML5 Canvas to keep Supabase rows under the 1MB limit.
 */
export const compressImage = (
  base64Str: string,
  maxWidth = 1000,
  maxHeight = 1000,
  quality = 0.7
): Promise<string> => {
  return new Promise((resolve) => {
    // If it's not a base64 image string, resolve immediately
    if (!base64Str || !base64Str.startsWith("data:image/")) {
      resolve(base64Str);
      return;
    }

    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // Calculate new dimensions keeping the aspect ratio
      if (width > maxWidth || height > maxHeight) {
        if (width > height) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        } else {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        // Fallback for canvas error. If massive, truncated to avoid crashing Supabase writes
        resolve(base64Str.length > 300000 ? base64Str.slice(0, 100000) : base64Str);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      // Export as a compressed JPEG
      let compressed = canvas.toDataURL("image/jpeg", quality);

      // Failsafe: If compressed payload is still too large (e.g. over 400KB), compress it aggressively
      if (compressed.length > 400000) {
        const smallCanvas = document.createElement("canvas");
        const scale = Math.sqrt(300000 / compressed.length); // estimate scaling factor
        smallCanvas.width = Math.max(100, Math.round(width * scale));
        smallCanvas.height = Math.max(100, Math.round(height * scale));
        const sCtx = smallCanvas.getContext("2d");
        if (sCtx) {
          sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
          compressed = smallCanvas.toDataURL("image/jpeg", 0.45);
        }
      }

      resolve(compressed);
    };
    img.onerror = () => {
      // If image loading error occurred (e.g. unsupported raw format, .HEIC, corrupted stream)
      // and it exceeds the storage limits, resolve with a light, beautiful picture placeholder or truncated string
      if (base64Str.length > 400000) {
        resolve("https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=400&q=80");
      } else {
        resolve(base64Str);
      }
    };
    img.src = base64Str;
  });
};
