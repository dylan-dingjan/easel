import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import "./kit";
import "./editor/globals.css";
import { router } from "./router";
import { storage } from "./storage";
import { UpdateBanner } from "./pwa/UpdateBanner";
import { disablePageZoom } from "./pwa/noPinchZoom";
import { startServiceWorker } from "./pwa/serviceWorker";
import { cleanUp } from "./data/cleanup";

disablePageZoom();

async function start() {
  // The worker serves stored files; storage must be loaded before the first read.
  await Promise.all([startServiceWorker(), storage.ready()]);
  void cleanUp().catch((e) => console.warn("Cleanup failed", e));
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <RouterProvider router={router} />
      <UpdateBanner />
    </StrictMode>,
  );
}

void start();
