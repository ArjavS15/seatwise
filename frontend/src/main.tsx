import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";

import App from "@/App";
import { AuthProvider } from "@/context/AuthContext";
import "@/index.css";

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root container #root was not found in index.html");
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        {/* Bottom-right keeps toasts clear of the navigation and its account controls. */}
        <Toaster position="bottom-right" closeButton />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
