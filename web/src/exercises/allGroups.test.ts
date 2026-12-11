import { describe, expect, it } from "vitest";
import { loadAllGroups } from "./allGroups";
import type { Deps } from "./offline";
import type { Exercise } from "./types";

const SQUAT: Exercise = { id: "e_2", name: "Squat", group: "legs" };
const FAILED = { ok: false, error: { code: "network", message: "could not reach the server" } } as const;

/**
 * @param fetchList - the fake API.
 * @param saved - collects the groups written to the fake device.
 * @returns dependencies with an empty device.
 */
function deps(fetchList: Deps["fetchList"], saved: string[] = []): Deps {
  return {
    fetchList,
    fetchOne: () => Promise.resolve(FAILED),
    store: {
      save: (group) => {
        saved.push(group);
        return Promise.resolve();
      },
      read: () => Promise.resolve(undefined),
      find: () => Promise.resolve(undefined),
    },
    now: () => 0,
  };
}

describe("loadAllGroups", () => {
  it("asks for and saves every group, also ones that were never opened", async () => {
    const saved: string[] = [];
    const all = await loadAllGroups(
      undefined,
      deps((group) => Promise.resolve({ ok: true, data: group === "legs" ? [SQUAT] : [] }), saved),
    );
    expect(all).toEqual([SQUAT]);
    expect(saved).toHaveLength(6);
  });

  it("keeps the groups that loaded when another one fails", async () => {
    const all = await loadAllGroups(
      undefined,
      deps((group) => Promise.resolve(group === "legs" ? { ok: true, data: [SQUAT] } : FAILED)),
    );
    expect(all).toEqual([SQUAT]);
  });
});
