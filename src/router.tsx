import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";
import { ConfirmProvider } from "./kit";
import { Shell } from "./Shell";
import { Toasts } from "./ui/Toasts";
import { Projects } from "./routes/Projects";
import { New } from "./routes/New";
import { Templates } from "./routes/Templates";
import { Brand } from "./routes/Brand";
import { Media } from "./routes/Media";
import { Trash } from "./routes/Trash";
import { More } from "./routes/More";
import { ErrorPage } from "./routes/ErrorPage";
import { NotFound } from "./routes/NotFound";

export const router = createBrowserRouter([
  {
    path: "/",
    errorElement: <ErrorPage />,
    element: (
      <ConfirmProvider>
        <Outlet />
        <Toasts />
      </ConfirmProvider>
    ),
    children: [
      {
        element: <Shell />,
        children: [
          { index: true, element: <Navigate to="/designs" replace /> },
          { path: "designs", element: <Projects /> },
          // Loaded on demand: the renderer behind the export is large.
          { path: "quick", errorElement: <ErrorPage />, lazy: async () => ({ Component: (await import("./routes/Quick")).Quick }) },
          { path: "new", element: <New /> },
          { path: "templates", element: <Templates /> },
          { path: "brand", element: <Brand /> },
          { path: "media", element: <Media /> },
          { path: "trash", element: <Trash /> },
          { path: "more", element: <More /> },
          { path: "*", element: <NotFound /> },
        ],
      },
      // Loaded on demand: the editor is much heavier than the overview.
      { path: "design/:id", errorElement: <ErrorPage />, lazy: async () => ({ Component: (await import("./routes/Design")).Design }) },
      { path: "present/:id", errorElement: <ErrorPage />, lazy: async () => ({ Component: (await import("./routes/Present")).Present }) },
    ],
  },
]);
