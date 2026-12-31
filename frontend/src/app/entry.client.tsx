import { startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { setReportSink } from "@omerdlw/core/utils";

setReportSink((scope, error, level) =>
  (level === "warn" ? console.warn : console.error)(scope, error),
);

startTransition(() => {
  hydrateRoot(document, <HydratedRouter useTransitions />);
});
