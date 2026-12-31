import {
  type PagesOptions,
  type TaskOptions,
  usePages as useAnyPages,
  useTask as useAnyTask,
} from "@omerdlw/core/hooks";
import { toast } from "@omerdlw/ui-sdk";

export type { Page, Pages, Task } from "@omerdlw/core/hooks";

const notify = (message: string) => {
  toast(message);
};

export const useTask = (options: TaskOptions) =>
  useAnyTask({ ...options, notify });

export const usePages = <T, C>(options: PagesOptions<T, C>) =>
  useAnyPages({ ...options, notify });
