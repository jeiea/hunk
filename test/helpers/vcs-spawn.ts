import { spyOn } from "bun:test";

/** Move a fixture ref just before the provider reads a patch, leaving every VCS command real. */
export async function withTestVcsRefMove<T>(
  beforeSpawn: (command: string[]) => void,
  load: () => Promise<T>,
) {
  const spawn = new Proxy(Bun.spawn, {
    apply(target, receiver, args) {
      if (Array.isArray(args[0])) beforeSpawn(args[0]);
      return Reflect.apply(target, receiver, args);
    },
  });
  const spy = spyOn(Bun, "spawn").mockImplementation(spawn);
  try {
    return await load();
  } finally {
    spy.mockRestore();
  }
}
