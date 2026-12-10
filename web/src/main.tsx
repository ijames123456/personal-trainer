import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { LanguageProvider } from "./i18n/LanguageProvider";
import "./index.css";
import { requestPersistence } from "./storage/persist";

const root = document.getElementById("root");
if (root === null) throw new Error("missing #root element in index.html");

// `navigator.storage` is missing on plain http, although the DOM types say it
// always exists; that is why the function accepts undefined.
requestPersistence(navigator.storage);

// StrictMode runs effects twice in dev on purpose, to expose missing cleanups.
createRoot(root).render(
  <StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </StrictMode>,
);
