import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { installStaticApi, readSite } from "./staticApi";
import "./vendor.css";
import "./index.css";

const site = readSite();
let bump: () => void = () => undefined;
// The app's /api routes, answered in the browser from the graph in the page.
installStaticApi(site, () => bump());

function Root() {
  const [version, setVersion] = useState(0);
  bump = () => setVersion(v => v + 1);
  return <App site={site} version={version} />;
}

const el = document.getElementById("kg-root");
if (el) createRoot(el).render(<React.StrictMode><Root /></React.StrictMode>);
