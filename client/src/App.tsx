import { Navigate, Route, Routes } from "react-router";
import { GuestOnly, OpenToAll, RequireUser } from "./components/AuthGates.tsx";
import UpdateNotice from "./components/UpdateNotice.tsx";
import AboutYouScreen from "./screens/AboutYouScreen.tsx";
import AccountScreen from "./screens/AccountScreen.tsx";
import CoachScreen from "./screens/CoachScreen.tsx";
import LoginScreen from "./screens/LoginScreen.tsx";
import PlanEditorScreen from "./screens/PlanEditorScreen.tsx";
import HistoryScreen from "./screens/HistoryScreen.tsx";
import WorkoutDetailsScreen from "./screens/WorkoutDetailsScreen.tsx";
import ExerciseChartScreen from "./screens/ExerciseChartScreen.tsx";
import LibraryScreen from "./screens/LibraryScreen.tsx";
import PlansScreen from "./screens/PlansScreen.tsx";
import ReadyPlanScreen from "./screens/ReadyPlanScreen.tsx";
import SignupScreen from "./screens/SignupScreen.tsx";
import StartWorkoutScreen from "./screens/StartWorkoutScreen.tsx";
import WorkoutScreen from "./screens/WorkoutScreen.tsx";

// The list of screens (URL -> screen). Adding or moving a screen is a change here.
function App() {
  return (
    <>
      <UpdateNotice />
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/signup" element={<SignupScreen />} />
        </Route>
        <Route element={<OpenToAll />}>
          <Route path="/library" element={<LibraryScreen />} />
          <Route path="/plans" element={<PlansScreen />} />
          <Route path="/plans/ready/:slug" element={<ReadyPlanScreen />} />
        </Route>
        <Route path="/" element={<Navigate to="/library" replace />} />
        <Route path="*" element={<Navigate to="/library" replace />} />
        <Route element={<RequireUser />}>
          <Route path="/plans/new" element={<PlanEditorScreen />} />
          <Route path="/plans/:id" element={<PlanEditorScreen />} />
          <Route path="/plans/:id/start" element={<StartWorkoutScreen />} />
          <Route path="/workout" element={<WorkoutScreen />} />
          <Route path="/history" element={<HistoryScreen />} />
          <Route path="/history/:id" element={<WorkoutDetailsScreen />} />
          <Route path="/history/exercise/:exerciseId" element={<ExerciseChartScreen />} />
          <Route path="/coach" element={<CoachScreen />} />
          <Route path="/about-you" element={<AboutYouScreen />} />
          <Route path="/account" element={<AccountScreen />} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
