// The sandbox lifecycle with the provider and Redis replaced: no network, no box, no cost.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLEAN_MARK, newRunUid, READY_MARK, RUN_UID_MAX, RUN_UID_MIN, runAsCommand, SWEEP_COMMAND } from "../../src/services/boxIsolation";

const box = vi.hoisted(() => ({ fromSnapshot: vi.fn(), get: vi.fn(), list: vi.fn() }));
const redis = vi.hoisted(() => ({ acquireLock: vi.fn(), releaseLock: vi.fn(), isRedisRateStoreConfigured: vi.fn() }));
vi.mock("@upstash/box", () => ({ Box: box }));
vi.mock("../../src/services/rateStore.js", () => redis);

const TEMPLATE = "Resources: {}";
/** What a healthy box answers to each kind of command. */
const answer = (command: string) => ({
  _stdout: command === SWEEP_COMMAND ? CLEAN_MARK : command.includes(READY_MARK) ? READY_MARK : "[]",
});
const fakeBox = () => ({
  files: { write: vi.fn(async () => {}) },
  exec: { command: vi.fn(async (command: string) => answer(command)) },
  delete: vi.fn(async () => {}),
});
/** The commands a box was given, by kind. */
const given = (b: ReturnType<typeof fakeBox>) =>
  b.exec.command.mock.calls.map(([c]) => (c === SWEEP_COMMAND ? "sweep" : c.startsWith("mkdir") ? "mkdir" : c.includes(READY_MARK) ? "prepare" : "run"));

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
    // 20 s to reach the box, 15 s to sweep it, 60 s to run, 15 s to sweep again
    expect(redis.acquireLock.mock.calls[0][2]).toBeGreaterThan(110_000);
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

describe("the boundary around learner work", () => {
  it("never runs the lab command as the account that can use sudo", async () => {
    const b = fakeBox();
    box.fromSnapshot.mockResolvedValue(b);
    const { lintCloudFormation } = await load();
    await lintCloudFormation(TEMPLATE);
    expect(given(b)).toEqual(["mkdir", "prepare", "run"]);
    const run = b.exec.command.mock.calls[2][0];
    expect(run).toMatch(/^sudo -n setpriv --reuid=(\d+) --regid=\1 --clear-groups --no-new-privs -- env -i /);
    expect(run).toContain("HOME=/nonexistent");
    expect(run).toContain("cfn-lint");
  });

  it("does not run the lab command at all when the identity cannot be set up", async () => {
    const b = fakeBox();
    b.exec.command.mockImplementation(async () => ({ _stdout: "sudo: a password is required" }));
    box.fromSnapshot.mockResolvedValue(b);
    const { lintCloudFormation } = await load();
    await expect(lintCloudFormation(TEMPLATE)).rejects.toMatchObject({ code: "sandbox_failed" });
    expect(given(b)).toEqual(["mkdir", "prepare"]);
    expect(b.delete).toHaveBeenCalledTimes(1);
  });

  it("gives each run an id from the learner range, and rejects a command it cannot quote", () => {
    for (let i = 0; i < 200; i++) {
      const uid = newRunUid();
      expect(uid).toBeGreaterThanOrEqual(RUN_UID_MIN);
      expect(uid).toBeLessThanOrEqual(RUN_UID_MAX);
    }
    expect(() => runAsCommand("/workspace/home/work/x", 20_001, "echo 'a'")).toThrow(/single quotes/);
  });

  it("sweeps using only paths written out in the command", () => {
    expect(SWEEP_COMMAND).not.toMatch(/rm\s+-\w*r/);
    for (const line of SWEEP_COMMAND.split("\n").filter((l) => l.includes("-delete"))) {
      expect(line).toMatch(/^sudo -n find \/(workspace\/home\/work|tmp) /);
    }
  });
});

describe("a kept box that may be dirty", () => {
  beforeEach(() => redis.acquireLock.mockResolvedValue("acquired"));

  it("is swept before and after every run", async () => {
    const agent = fakeBox();
    box.get.mockResolvedValue(agent);
    const { lintCloudFormation } = await load();
    await lintCloudFormation(TEMPLATE, { runner: "agent" });
    expect(given(agent)).toEqual(["sweep", "mkdir", "prepare", "run", "sweep"]);
  });

  it("takes no learner work when it cannot be proved clean, and says so", async () => {
    const agent = fakeBox();
    agent.exec.command.mockImplementation(async () => ({ _stdout: "@@DIRTY@@ processes" }));
    box.get.mockResolvedValue(agent);
    box.list.mockResolvedValue([{ id: "test-agent", status: "idle" }]);
    box.fromSnapshot.mockResolvedValue(fakeBox());
    const { lintCloudFormation, agentBoxState, cleanAgentBox } = await load();
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "throwaway" });
    expect(agent.files.write).not.toHaveBeenCalled();
    expect(given(agent).every((c) => c === "sweep")).toBe(true);
    await expect(agentBoxState()).resolves.toBe("dirty");
    await expect(cleanAgentBox()).resolves.toBe("failed");
  });

  it("is reported after a failed cleanup, kept out of use, and returns once a sweep passes", async () => {
    const agent = fakeBox();
    let broken = false;
    agent.exec.command.mockImplementation(async (command: string) => {
      if (broken && command === SWEEP_COMMAND) throw new Error("box did not answer");
      if (command.startsWith("sudo -n setpriv")) broken = true; // the run leaves the box unable to clean up
      return answer(command);
    });
    box.get.mockResolvedValue(agent);
    box.list.mockResolvedValue([{ id: "test-agent", status: "idle" }]);
    box.fromSnapshot.mockResolvedValue(fakeBox());
    const { lintCloudFormation, agentBoxState } = await load();
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "agent" });
    await expect(agentBoxState()).resolves.toBe("dirty");
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "throwaway" });
    broken = false;
    agent.exec.command.mockImplementation(async (command: string) => answer(command));
    await expect(lintCloudFormation(TEMPLATE, { runner: "agent" })).resolves.toMatchObject({ ranIn: "agent" });
    await expect(agentBoxState()).resolves.toBe("idle");
  });

  it("is swept again after a run that timed out", async () => {
    vi.useFakeTimers();
    const agent = fakeBox();
    agent.exec.command.mockImplementation((command: string) =>
      command.startsWith("sudo -n setpriv") ? new Promise(() => {}) : Promise.resolve(answer(command)),
    );
    box.get.mockResolvedValue(agent);
    const { lintCloudFormation } = await load();
    const run = lintCloudFormation(TEMPLATE, { runner: "agent" }).catch((e) => e.code);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await run).toBe("timeout");
    expect(given(agent)).toEqual(["sweep", "mkdir", "prepare", "run", "sweep"]);
    expect(redis.releaseLock).toHaveBeenCalledTimes(1);
  });
});
