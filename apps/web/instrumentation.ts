export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.OUTFYND_MODE === "demo"
  ) {
    const { market } = await import("./lib/market");
    const globalJobs = globalThis as unknown as {
      outfyndJobs?: ReturnType<typeof setInterval>;
    };
    if (!globalJobs.outfyndJobs)
      globalJobs.outfyndJobs = setInterval(() => {
        try {
          market().processJobs();
        } catch {
          /* Retry on the next tick. No private records are logged. */
        }
      }, 30000);
    globalJobs.outfyndJobs.unref();
  }
}
