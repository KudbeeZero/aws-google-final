// The sandbox lifecycle with the provider and Redis replaced: no network, no box, no cost.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const box = vi.hoisted(() => ({ fromSnapshot: vi.fn(), get: vi.fn(), list: vi.fn() }));
const redis = vi.hoisted(() => ({ acquireLock: vi.fn(), releaseLock: vi.fn(), isRedisRateStoreConfigured: vi.fn() }));
vi.mock("@upstash/box", () => ({ Box: box }));
vi.mock("../../src/services/rateStore.js", () => redis);

const TEMPLATE = "Resources: {}";
const fakeBox = () => ({
  files: { write: vi.fn(async () => {}) },
  exec: { command: vi.fn(async () => ({ _stdout: "[]" })) },
  delete: vi.fn(async () => {}),
});

const load = () => import("../../src/services/boxLab");

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("UPSTASH_BOX_API_KEY", "test-key");
  vi.stubEnv("BOX_LAB_SNAPSHOT_ID", "test-snapshot");
  vi.stubEnv("AGENT_BOX_ID", "test-agent");
  vi.stubEnv("BOX_LAB_MAX_CONCURRENT", "2");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("throwaway boxes", () => {
  it("runs with no network and deletes the box", async () => {
    const b = fakeBox();
    box.fromSnapshot.mockResolvedValue(b);
    const { lintCloudFormation } = await load();
    await expect(lintCloudFormation(TEMPLATE)).resolves.toMatchObject({ ranIn: "throwaway" });
    expect(box.fromSnapshot.mock.calls[0][1]).toMatchObject({ networkPolicy: { mode: "deny-all" } });
    expect(b.delete).toHaveBeenCalledTimes(1);
  });

  it("deletes a box that arrives after the timeout, and keeps its slot until then", async () => {
    vi.useFakeTimers();
    const arrive: ((b: unknown) => void)[] = [];
    box.fromSnapshot.mockImplementation(() => new Promise((resolve) => arrive.push(resolve)));
    const { lintCloudFormation } = await load();

    const slow = [lintCloudFormation(TEMPLATE), lintCloudFormation(TEMPLATE)].map((p) => p.catch((e) => e.code));
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await Promise.all(slow)).toEqual(["timeout", "timeout"]);
    await expect(lintCloudFormation(TEMPLATE)).rejects.toMatchObject({ code: "busy" });

    const late = [fakeBox(), fakeBox()];
    arrive.forEach((resolve, i) => resolve(late[i]));
    await vi.advanceTimersByTimeAsync(0);
    for (const b of late) {
      expect(b.delete).toHaveBeenCalledTimes(1);
      expect(b.exec.command).not.toHaveBeenCalled();
    }
    box.fromSnapshot.mockResolvedValue(fakeBox());
    await expect(lintCloudFormation(TEMPLATE)).resolves.toBeTruthy();
  });

  it("frees the slot when the box could not be created", async () => {
    box.fromSnapshot.mockRejectedValue(new Error("provider down"));
    const { lintCloudFormation } = await load();
    for (let i = 0; i < 4; i++) await expect(lintCloudFormation(TEMPLATE)).rejects.toMatchObject({ code: "sandbox_failed" });
  });
});

describe("agent box lock", () => {
  it("outlives the longest possible hold", async () => {
    const agent = fakeBox();
    box.get.mockResolvedValue(agent);
    redis.acquireLock.mockResolvedValue("acquired");
    const { lintCloudFormation } = await load();
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "agent" });
    // 20 s to reach the box, 60 s to run, 15 s to clean up
    expect(redis.acquireLock.mock.calls[0][2]).toBeGreaterThan(95_000);
    expect(agent.delete).not.toHaveBeenCalled();
    expect(redis.releaseLock).toHaveBeenCalledTimes(1);
  });

  it("uses a throwaway box, and skips hygiene, when a configured Redis cannot be reached", async () => {
    box.fromSnapshot.mockResolvedValue(fakeBox());
    redis.acquireLock.mockResolvedValue("unavailable");
    redis.isRedisRateStoreConfigured.mockReturnValue(true);
    const { lintCloudFormation, cleanAgentBox } = await load();
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "throwaway" });
    await expect(cleanAgentBox()).resolves.toBe("busy");
    expect(box.get).not.toHaveBeenCalled();
  });

  it("still serves a single server that has no Redis at all", async () => {
    box.get.mockResolvedValue(fakeBox());
    redis.acquireLock.mockResolvedValue("unavailable");
    redis.isRedisRateStoreConfigured.mockReturnValue(false);
    const { lintCloudFormation } = await load();
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "agent" });
  });

  it("does not start work in the box after the run has timed out", async () => {
    vi.useFakeTimers();
    const agent = fakeBox();
    let written: () => void = () => {};
    agent.files.write.mockImplementation(() => new Promise<void>((resolve) => (written = resolve)));
    box.get.mockResolvedValue(agent);
    redis.acquireLock.mockResolvedValue("acquired");
    const { lintCloudFormation } = await load();
    const run = lintCloudFormation(TEMPLATE, { runner: "agent" }).catch((e) => e.code);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await run).toBe("timeout");
    const before = agent.exec.command.mock.calls.length;
    written();
    await vi.advanceTimersByTimeAsync(0);
    expect(agent.exec.command.mock.calls.length).toBe(before);
  });
});
