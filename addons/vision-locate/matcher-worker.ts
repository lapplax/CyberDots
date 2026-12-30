import type {
  PyramidLevel,
  RawImage,
  SharedPyramidLevel,
  SliceMatchResult,
} from './pyramid-core';
import { INLINE_MATCHER_WORKER_CODE } from './worker-script';

type WorkerInstance = import('node:worker_threads').Worker;
type WorkerTaskResult = Array<{ idx: number; result: SliceMatchResult | null }>;

interface WorkerResponseMsg {
  taskId?: number;
  results?: WorkerTaskResult;
  error?: string;
}

interface PoolSlot {
  worker: WorkerInstance;
  busy: boolean;
  dead: boolean;
  currentResolve?: (val: WorkerTaskResult) => void;
  currentReject?: (err: Error) => void;
}

interface PendingWaiter {
  resolve: (slot: PoolSlot) => void;
  reject: (err: Error) => void;
}

const IDLE_TTL_MS = 60_000;
const pool: PoolSlot[] = [];
const waiters: PendingWaiter[] = [];
let maxPoolWorkers = 0;
let nextTaskId = 1;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let workerCtorPromise: Promise<{
  WorkerCtor: typeof import('node:worker_threads').Worker;
  maxWorkers: number;
} | null> | null = null;

/**
 * 持久化 Worker 池：懒创建、复用工作线程，空闲 IDLE_TTL_MS 后自动回收并确保进程退出不挂起。
 */
async function getWorkerRuntime(): Promise<{
  WorkerCtor: typeof import('node:worker_threads').Worker;
  maxWorkers: number;
} | null> {
  if (!workerCtorPromise) {
    workerCtorPromise = (async () => {
      try {
        const wt = await import('node:worker_threads');
        const os = await import('node:os');
        const cpu = Math.max(1, os.cpus().length - 1);
        return { WorkerCtor: wt.Worker, maxWorkers: Math.min(cpu, 8) };
      } catch {
        return null;
      }
    })();
  }
  return workerCtorPromise;
}

function scheduleIdleCleanup(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (pool.length === 0) return;
  if (pool.some((s) => s.busy) || waiters.length > 0) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (pool.some((s) => s.busy) || waiters.length > 0) return;
    void shutdownVisionLocatePool();
  }, IDLE_TTL_MS);
  idleTimer.unref?.();
}

function removeSlot(slot: PoolSlot, err?: Error): void {
  if (slot.dead) return;
  slot.dead = true;
  slot.busy = false;
  const idx = pool.indexOf(slot);
  if (idx !== -1) pool.splice(idx, 1);
  if (slot.currentReject) {
    const rej = slot.currentReject;
    slot.currentResolve = undefined;
    slot.currentReject = undefined;
    rej(err ?? new Error('vision-locate worker terminated'));
  }
  slot.worker.terminate().catch(() => 0);
}

function createSlot(WorkerCtor: typeof import('node:worker_threads').Worker): PoolSlot {
  const worker = new WorkerCtor(INLINE_MATCHER_WORKER_CODE, { eval: true });
  worker.unref();
  const slot: PoolSlot = { worker, busy: false, dead: false };

  worker.on('message', (msg: WorkerResponseMsg) => {
    const res = slot.currentResolve;
    const rej = slot.currentReject;
    slot.currentResolve = undefined;
    slot.currentReject = undefined;
    slot.busy = false;
    worker.unref();

    const nextWaiter = waiters.shift();
    if (nextWaiter) {
      slot.busy = true;
      nextWaiter.resolve(slot);
    } else {
      scheduleIdleCleanup();
    }

    if (msg?.error) {
      rej?.(new Error(msg.error));
    } else {
      res?.(msg?.results ?? []);
    }
  });

  worker.on('error', (err) => {
    removeSlot(slot, err instanceof Error ? err : new Error(String(err)));
  });

  worker.on('exit', (code) => {
    removeSlot(slot, new Error(`vision-locate worker exited with code ${code}`));
  });

  pool.push(slot);
  return slot;
}

async function acquireSlot(
  WorkerCtor: typeof import('node:worker_threads').Worker,
  cap: number
): Promise<PoolSlot> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  for (const slot of pool) {
    if (!slot.busy && !slot.dead) {
      slot.busy = true;
      return slot;
    }
  }
  if (pool.length < cap) {
    const slot = createSlot(WorkerCtor);
    slot.busy = true;
    return slot;
  }
  return new Promise<PoolSlot>((resolve, reject) => {
    waiters.push({ resolve, reject });
  });
}

function dispatchToSlot(slot: PoolSlot, payload: Record<string, unknown>): Promise<WorkerTaskResult> {
  return new Promise<WorkerTaskResult>((resolve, reject) => {
    if (slot.dead) {
      reject(new Error('vision-locate worker slot dead'));
      return;
    }
    slot.currentResolve = resolve;
    slot.currentReject = reject;
    slot.worker.ref();
    try {
      slot.worker.postMessage(payload);
    } catch (err) {
      slot.currentResolve = undefined;
      slot.currentReject = undefined;
      slot.busy = false;
      slot.worker.unref();
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function shutdownVisionLocatePool(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  while (waiters.length > 0) {
    waiters.shift()!.reject(new Error('vision-locate pool shut down'));
  }
  const slots = pool.splice(0, pool.length);
  await Promise.all(
    slots.map(async (slot) => {
      slot.dead = true;
      slot.busy = false;
      slot.currentResolve = undefined;
      slot.currentReject = undefined;
      await slot.worker.terminate().catch(() => 0);
    })
  );
}

export function getVisionLocatePoolSize(): number {
  return pool.length;
}

export async function runParallelWorkers(params: {
  refPyramid: PyramidLevel[];
  fullRefWidth: number;
  fullRefHeight: number;
  offsetX: number;
  offsetY: number;
  jobs: Array<{ idx: number; url: string; rgba: RawImage }>;
}): Promise<WorkerTaskResult | null> {
  if (typeof SharedArrayBuffer === 'undefined' || params.jobs.length < 2) {
    return null;
  }
  const runtime = await getWorkerRuntime();
  if (!runtime || runtime.maxWorkers <= 1) return null;
  maxPoolWorkers = runtime.maxWorkers;

  const workerCount = Math.min(params.jobs.length, maxPoolWorkers);
  if (workerCount <= 1) return null;

  const sharedPyramid: SharedPyramidLevel[] = params.refPyramid.map((lvl) => {
    const sab = new SharedArrayBuffer(lvl.data.byteLength);
    new Uint8Array(sab).set(lvl.data);
    return {
      width: lvl.width,
      height: lvl.height,
      scaleFactor: lvl.scaleFactor,
      buffer: sab,
    };
  });

  // Pack slice RGBA pixels into one SharedArrayBuffer to avoid clone overhead
  let totalSliceBytes = 0;
  for (const j of params.jobs) {
    totalSliceBytes += j.rgba.data.byteLength;
  }
  const slicesSab = new SharedArrayBuffer(totalSliceBytes);
  const slicesView = new Uint8Array(slicesSab);
  let cursor = 0;
  const packedJobs = params.jobs.map((j) => {
    const byteOffset = cursor;
    const byteLength = j.rgba.data.byteLength;
    slicesView.set(j.rgba.data, byteOffset);
    cursor += byteLength;
    return {
      idx: j.idx,
      url: j.url,
      width: j.rgba.width,
      height: j.rgba.height,
      buffer: slicesSab,
      byteOffset,
      byteLength,
    };
  });

  const buckets: Array<typeof packedJobs> = Array.from({ length: workerCount }, () => []);
  for (let i = 0; i < packedJobs.length; i++) {
    buckets[i % workerCount].push(packedJobs[i]);
  }

  try {
    const allResults = await Promise.all(
      buckets.map(async (bucket) => {
        const slot = await acquireSlot(runtime.WorkerCtor, maxPoolWorkers);
        const taskId = nextTaskId++;
        return dispatchToSlot(slot, {
          taskId,
          sharedPyramid,
          fullRefWidth: params.fullRefWidth,
          fullRefHeight: params.fullRefHeight,
          offsetX: params.offsetX,
          offsetY: params.offsetY,
          jobs: bucket,
        });
      })
    );
    return allResults.flat();
  } catch {
    return null;
  }
}
