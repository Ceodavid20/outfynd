export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.OUTFYND_MODE !== "demo"
  )
    return;
  const { market } = await import("../web/lib/market");
  const state = globalThis as unknown as {
    outfyndSellerJobs?: ReturnType<typeof setInterval>;
  };
  state.outfyndSellerJobs ??= setInterval(() => {
    try {
      market().processJobs();
    } catch {
      /* Retry next tick. */
    }
  }, 30000);
  state.outfyndSellerJobs.unref();
}
