import { ServiceProvider, createScheduler, type Scheduler } from '@guren/core'
import { scheduleTasksKernel } from '../Console/Kernel.js'

/**
 * Feeds the kernel's tasks to the scheduler bound as `scheduler`. The
 * long-lived server starts it from the bootstrap; `schedule:run`/`schedule:list`
 * read the same kernel directly.
 */
export default class SchedulingProvider extends ServiceProvider {
  register(): void {
    this.container.singleton('scheduler', () => {
      const scheduler = createScheduler({ logger: console.log })

      for (const task of scheduleTasksKernel().buildTasks()) {
        scheduler.addTask(task)
      }

      return scheduler
    })
  }

  boot(): void {
    // Eager, so a kernel that throws fails the boot rather than the first firing.
    this.container.make<Scheduler>('scheduler')
  }
}
