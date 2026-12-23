import { Link, useParams } from "react-router";
import screen from "../components/Screen.module.css";

// Placeholder so the Plans list links work. The real editor is built in steps 8b-8e.
function PlanEditorScreen() {
  const { id } = useParams();

  return (
    <main className={screen.screen}>
      <h1>{id ? "Edit plan" : "New plan"}</h1>
      <p className={screen.muted}>The plan editor is coming next.</p>
      <Link to="/plans">Back to plans</Link>
    </main>
  );
}

export default PlanEditorScreen;
