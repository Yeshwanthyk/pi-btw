import { randomUUID } from "node:crypto";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

interface InteractiveReply<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function interactiveRequest<T>(
  pi: ExtensionAPI,
  action: "ping" | "spawn" | "list" | "open" | "show" | "close",
  payload: Record<string, unknown> = {},
  timeoutMs = 10_000,
): Promise<T> {
  const requestId = randomUUID();
  const channel = `subagents:interactive:${action}`;
  const replyChannel = `${channel}:reply:${requestId}`;

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const unsubscribe = pi.events.on(replyChannel, (raw: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      const reply = raw as InteractiveReply<T>;
      if (reply.success) resolve(reply.data as T);
      else
        reject(
          new Error(reply.error ?? "pi-subagents interactive request failed."),
        );
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      unsubscribe();
      reject(
        new Error(
          "pi-subagents interactive API is unavailable. Install or update git:github.com/Yeshwanthyk/pi-subagents and reload Pi.",
        ),
      );
    }, timeoutMs);
    pi.events.emit(channel, { ...payload, requestId });
  });
}
