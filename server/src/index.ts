import cors from "cors";
import express from "express";

const app = express();
const port = Number(process.env.PORT) || 3001;
// The only origin allowed to call this API from a browser.
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(cors({ origin: clientOrigin }));

// Used to check that the server is up (by us now, and by the host later).
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

// Vercel imports the app from this file and runs it as a function.
export default app;
