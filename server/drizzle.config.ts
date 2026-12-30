import { defineConfig } from "drizzle-kit";

// Used by drizzle-kit only (generate and migrate), run from the developer's machine.
export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/schema.ts", "./src/knowledge-schema.ts"],
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
