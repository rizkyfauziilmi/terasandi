import { describe, expect, it } from "vitest";

import { planFileRestore, resolveRestoredParentId } from "./trash-unit";

describe("trash unit", () => {
  it("keeps files in active folders and detaches the rest", () => {
    const plan = planFileRestore(
      [
        { id: "in-active", folderId: "active" },
        { id: "in-trashed", folderId: "trashed" },
        { id: "at-root", folderId: null },
      ],
      new Set(["active"]),
    );

    expect(plan.keepIds).toEqual(["in-active"]);
    expect(plan.detachIds).toEqual(["in-trashed", "at-root"]);
  });

  it("restores a folder to its parent only when the parent is active", () => {
    const active = new Set(["active"]);

    expect(resolveRestoredParentId("active", active)).toBe("active");
    expect(resolveRestoredParentId("trashed", active)).toBeNull();
    expect(resolveRestoredParentId(null, active)).toBeNull();
  });
});
