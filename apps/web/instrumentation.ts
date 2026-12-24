export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.OUTFYND_MODE === "demo"
  ) {
    const { market } = await import("./lib/market");
    const { runAIQueue } = await import("./lib/ai-runner");
    const globalJobs = globalThis as unknown as {
      outfyndJobs?: ReturnType<typeof setInterval>;
    };
    if (!globalJobs.outfyndJobs)
      globalJobs.outfyndJobs = setInterval(() => {
        try {
          market().processJobs();
          runAIQueue();
        } catch {
          /* Retry on the next tick. No private records are logged. */
        }
      }, 30000);
    globalJobs.outfyndJobs.unref();
  }
}
