import { Schedule } from "@guren/core";
import { purgeExpiredTrash } from "../Services/Trash.js";

/** Schedules discovered by `guren schedule:list` and `guren schedule:run`. The
 *  provider feeds the same tasks to the long-lived scheduler. */
export function scheduleTasksKernel(): Schedule {
  const schedule = new Schedule();

  schedule
    .call(async () => {
      await purgeExpiredTrash();
    })
    .daily()
    .name("trash:auto-purge");

  return schedule;
}

export default scheduleTasksKernel;
