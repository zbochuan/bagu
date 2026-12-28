export class BoundedByteCollector {
  private readonly chunks: Buffer[] = [];
  private totalBytes = 0;
  public truncated = false;

  constructor(private readonly maxBytes: number) {}

  push(chunk: Buffer): void {
    if (chunk.length === 0) return;
    if (this.totalBytes >= this.maxBytes) {
      this.truncated = true;
      return;
    }
    const remaining = this.maxBytes - this.totalBytes;
    if (chunk.length <= remaining) {
      this.chunks.push(chunk);
      this.totalBytes += chunk.length;
    } else {
      this.chunks.push(chunk.subarray(0, remaining));
      this.totalBytes += remaining;
      this.truncated = true;
    }
  }

  toString(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

export class ConcurrencySemaphore {
  private active = 0;
  private readonly waiters: Array<{
    grant: () => void;
    cancel: () => void;
  }> = [];

  constructor(private readonly maxConcurrent: number) {}

  get activeCount(): number {
    return this.active;
  }

  get queuedCount(): number {
    return this.waiters.length;
  }

  async acquire(signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return false;
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return true;
    }
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const cleanup = () => {
        if (signal) {
          signal.removeEventListener("abort", onAbort);
        }
      };
      const waiter = {
        grant: () => {
          if (settled) return;
          settled = true;
          cleanup();
          this.active += 1;
          resolve(true);
        },
        cancel: () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(false);
        },
      };
      const onAbort = () => {
        const idx = this.waiters.indexOf(waiter);
        if (idx >= 0) {
          this.waiters.splice(idx, 1);
        }
        waiter.cancel();
      };
      this.waiters.push(waiter);
      if (signal) {
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    while (this.active < this.maxConcurrent && this.waiters.length > 0) {
      const next = this.waiters.shift();
      next?.grant();
      if (next) return;
    }
  }
}

export function killProcessGroup(pid: number | undefined, signal: NodeJS.Signals = "SIGKILL"): void {
  if (!pid || pid <= 0) return;
  if (process.platform === "win32") {
    try {
      process.kill(pid, signal);
    } catch {
      // Ignore already-exited processes.
    }
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ESRCH") return;
    try {
      process.kill(pid, signal);
    } catch {
      // Ignore already-exited processes.
    }
  }
}
