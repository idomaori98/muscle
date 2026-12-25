import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { UnauthorizedError } from "./api.ts";
import App from "./App.tsx";
import { currentUserKey } from "./lib/current-user.ts";
import "./index.css";

// One cache for all server data. Screens read through it (useQuery), so the same
// request is shared and remembered instead of being repeated on every screen.
const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: checkLogin }),
  mutationCache: new MutationCache({ onError: checkLogin }),
});

// After a 401 from any request, ask again who is logged in. If the answer is nobody,
// RequireUser opens the login screen.
function checkLogin(error: Error) {
  if (error instanceof UnauthorizedError) {
    queryClient.invalidateQueries({ queryKey: currentUserKey });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
