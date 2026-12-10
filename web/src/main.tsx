import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

const root = document.getElementById("root");
if (root === null) throw new Error("missing #root element in index.html");

// StrictMode runs effects twice in dev on purpose, to expose missing cleanups.
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
