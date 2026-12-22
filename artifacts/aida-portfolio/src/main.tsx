import { createRoot } from "react-dom/client";

import App from "./App";
import { installNavigationScroll } from "./lib/navigation-scroll";

import "./index.css";
import "./playful-studio-editorial.css";
import "./public-minimal-ui.css";

installNavigationScroll();

createRoot(document.getElementById("root")!).render(<App />);
