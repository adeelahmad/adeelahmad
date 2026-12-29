import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./vendor.css";
import "./index.css";

const el = document.getElementById("kg-root");
if (el) createRoot(el).render(<React.StrictMode><App /></React.StrictMode>);
