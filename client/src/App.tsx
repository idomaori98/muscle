// A type annotation (": string") tells TypeScript what kind of value a variable holds.
const appName: string = "Training App";
const tagline: string = "Log your sets. Get coached.";

function App() {
  return (
    <main style={{ padding: "2rem 1rem" }}>
      <h1>{appName}</h1>
      <p>{tagline}</p>
    </main>
  );
}

export default App;
