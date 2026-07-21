import assert from "node:assert/strict";
import test from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { interactiveRequest } from "../extensions/btw/client.ts";

function fakePi(
  handler: (
    channel: string,
    data: unknown,
    emit: (channel: string, data: unknown) => void,
  ) => void,
) {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const emit = (channel: string, data: unknown) => {
    for (const listener of listeners.get(channel) ?? []) listener(data);
  };
  return {
    events: {
      on(channel: string, listener: (data: unknown) => void) {
        const set = listeners.get(channel) ?? new Set();
        set.add(listener);
        listeners.set(channel, set);
        return () => set.delete(listener);
      },
      emit(channel: string, data: unknown) {
        handler(channel, data, emit);
      },
    },
  } as unknown as ExtensionAPI;
}

test("interactiveRequest resolves a successful correlated reply", async () => {
  const pi = fakePi((channel, data, emit) => {
    const requestId = (data as { requestId: string }).requestId;
    queueMicrotask(() =>
      emit(`${channel}:reply:${requestId}`, {
        success: true,
        data: { id: "sa-1" },
      }),
    );
  });
  assert.deepEqual(await interactiveRequest<{ id: string }>(pi, "list"), {
    id: "sa-1",
  });
});

test("interactiveRequest reports provider errors", async () => {
  const pi = fakePi((channel, data, emit) => {
    const requestId = (data as { requestId: string }).requestId;
    queueMicrotask(() =>
      emit(`${channel}:reply:${requestId}`, { success: false, error: "nope" }),
    );
  });
  await assert.rejects(interactiveRequest(pi, "ping"), /nope/);
});
