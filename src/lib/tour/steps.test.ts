import { describe, expect, it } from "vitest";

import { tourStepsFor } from "./steps";

describe("tourStepsFor", () => {
  it("gives admins the dashboard step", () => {
    expect(tourStepsFor({ isAdmin: true }).map((step) => step.id)).toContain(
      "dashboard",
    );
  });

  it("hides the dashboard step from regular users", () => {
    expect(
      tourStepsFor({ isAdmin: false }).map((step) => step.id),
    ).not.toContain("dashboard");
  });

  it("keeps every target unique and every step described", () => {
    const steps = tourStepsFor({ isAdmin: true });

    expect(new Set(steps.map((step) => step.target)).size).toBe(steps.length);
    expect(
      steps.every((step) => step.title.trim() && step.description.trim()),
    ).toBe(true);
  });
});
