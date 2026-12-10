import { afterEach, describe, expect, it, vi } from "vitest";
import { createPatternStore } from "./session-store";
import { blockedLocalStorageStub, localStorageStub } from "./testing";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function flushPatternSave(): void {
  vi.advanceTimersByTime(300);
}

function stubStorage(): Map<string, string> {
  const stub = localStorageStub();
  vi.stubGlobal("window", stub.window);
  return stub.values;
}

describe("session pattern storage", () => {
  const pattern = {
    code: 's("bd*4").gain(0.8)',
    customTitle: "Warehouse",
  };

  function storeWithSavedPattern() {
    vi.useFakeTimers();
    const values = stubStorage();
    const store = createPatternStore();
    store.save(pattern);
    flushPatternSave();
    return { store, values };
  }

  it("debounces and coalesces saves, and returns pending edits before flush", () => {
    const { store, values } = storeWithSavedPattern();
    const edited = { ...pattern, code: 's("bd sd")' };

    store.save({ ...pattern, code: 's("bd")' });
    store.save(edited);
    expect(createPatternStore().load()).toEqual(pattern);
    expect(store.load()).toEqual(edited);

    // A route remount saves the value it just restored; keep the pending edit.
    store.save(edited);
    flushPatternSave();
    expect(values.size).toBe(1);
    expect(createPatternStore().load()).toEqual(edited);
  });

  it("flushes pending edits and cleared editors immediately", () => {
    const { store, values } = storeWithSavedPattern();
    const newest = { ...pattern, code: 's("hh*8")' };
    store.save(newest);
    store.flush();
    expect(createPatternStore().load()).toEqual(newest);

    store.save({ ...pattern, code: "  " });
    expect(store.load()).toBeNull();
    store.flush();
    expect(values.size).toBe(0);
    expect(createPatternStore().load()).toBeNull();
  });

  it("persists valid shareId and originShareId while rejecting malformed share ids", () => {
    vi.useFakeTimers();
    const values = stubStorage();
    const store = createPatternStore();

    store.save({ ...pattern, shareId: "short" });
    flushPatternSave();
    expect(values.size).toBe(0);

    const shared = { ...pattern, shareId: "Abc_123-xYz9", originShareId: "Abc_123-xYz9" };
    store.save(shared);
    flushPatternSave();
    expect(store.load()).toEqual(shared);
  });

  it("clamps over-long titles, preserves last valid copy on oversized code, and survives corrupt JSON", () => {
    const { store, values } = storeWithSavedPattern();
    const newest = { ...pattern, code: 's("hh*8")', customTitle: "t".repeat(80) };

    store.save(newest);
    store.save({ ...newest, code: "x".repeat(30_001) });
    flushPatternSave();
    expect(createPatternStore().load()).toEqual({
      code: newest.code,
      customTitle: "t".repeat(60),
    });

    values.set("purple.session-pattern.v1", "not json");
    expect(store.load()).toBeNull();
  });

  it("stays inert when storage is blocked", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", blockedLocalStorageStub());
    const store = createPatternStore();

    store.save(pattern);
    expect(() => store.flush()).not.toThrow();
    expect(() => flushPatternSave()).not.toThrow();
    expect(store.load()).toBeNull();
  });
});
