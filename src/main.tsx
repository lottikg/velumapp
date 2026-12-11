import { LazyMotion, MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./lib/i18n";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      {/* The animation engine arrives after the first screen: the fade starts when it loads. */}
      <LazyMotion features={() => import("./components/layout/motionFeatures").then((m) => m.default)}>
        <App />
      </LazyMotion>
    </MotionConfig>
  </StrictMode>,
);
