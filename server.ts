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