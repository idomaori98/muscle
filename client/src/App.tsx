import { useEffect, useState } from "react";

// Where the API lives. Set VITE_API_URL to override it (e.g. in production).
const apiUrl: string = import.meta.env.VITE_API_URL || "http://localhost:3001";

function App() {
  const [serverStatus, setServerStatus] = useState("checking...");

  useEffect(() => {
    fetch(`${apiUrl}/health`)
      .then((res) => res.json())
      .then((data) => setServerStatus(data.status))
      .catch(() => setServerStatus("unreachable"));
  }, []);

  return (
    <main style={{ padding: "2rem 1rem" }}>
      <h1>Training App</h1>
      <p>Log your sets. Get coached.</p>
      <p>Server: {serverStatus}</p>
    </main>
  );
}

export default App;
