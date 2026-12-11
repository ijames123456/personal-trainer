// The picker needs every group, but the API lists one group at a time and the
// device only holds the groups that were loaded before.
import { loadList, type Deps } from "./offline";
import { MUSCLE_GROUPS, type Exercise } from "./types";

/**
 * Loads every group's list, which also saves each one on the device.
 * @param deps - outside world; tests replace it.
 * @returns the exercises of the groups that could be loaded; a group that
 * failed adds nothing.
 */
export async function loadAllGroups(deps?: Deps): Promise<Exercise[]> {
  const lists = await Promise.all(MUSCLE_GROUPS.map((group) => loadList(group, undefined, deps)));
  return lists.flatMap((list) => (list.ok ? list.data : []));
}
