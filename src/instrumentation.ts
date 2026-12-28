// Next.js calls register() once when the server starts: apply pending data migrations.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DEMO_MODE === "true" || !process.env.DATABASE_URL) return;
  const { runSchemaMigrations } = await import("./lib/schema");
  await runSchemaMigrations().catch((e) => console.error("Schema migrations failed", e));
  const { runDataMigrations } = await import("./lib/catalogue");
  await runDataMigrations();
}
