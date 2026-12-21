import express from "express";

const app = express();
const port = Number(process.env.PORT) || 3001;

// Used to check that the server is up (by us now, and by the host later).
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
