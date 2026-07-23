import type {
  ExtensionAPI,
  ExtensionCommandContext,
  SessionEntry,
} from "@earendil-works/pi-coding-agent";
import { interactiveRequest } from "./client.ts";

const OWNER = "btw";
const ENTRY_TYPE = "pi-btw-session";
const BTW_TOOLS = [
  "read",
  "grep",
  "find",
  "ls",
  "web_search",
  "fetch_content",
  "get_search_content",
] as const;

interface InteractiveSession {
  id: string;
  owner: string;
  title: string;
  status: "running" | "done" | "error";
  createdAt: number;
  cwd: string;
  sessionFile?: string;
  host?: "herdr" | "cmux" | "tmux";
  target?: string;
}

interface BtwRecord {
  id: string;
  title: string;
  createdAt: number;
  sessionFile?: string;
  location: "floating" | "external" | "closed";
  host?: "herdr" | "cmux" | "tmux";
  target?: string;
}

export function currentBtwExternalHost(
  env: NodeJS.ProcessEnv = process.env,
): "herdr" | undefined {
  return env.HERDR_ENV === "1" && env.HERDR_WORKSPACE_ID ? "herdr" : undefined;
}

function titleFor(question: string): string {
  const firstLine =
    question
      .split("\n")
      .find((line) => line.trim())
      ?.trim() ?? "Side question";
  return firstLine.length > 64 ? `${firstLine.slice(0, 63)}…` : firstLine;
}

function sidePrompt(question: string): string {
  return [
    "You are a persistent side conversation forked from the parent Pi session.",
    "Answer the user's question directly. You may inspect files and research with the available read-only tools.",
    "Do not modify files, execute shell commands, delegate work, or inject anything into the parent conversation.",
    "The user may continue this discussion across multiple turns.",
    "",
    question,
  ].join("\n");
}

function recordFromEntry(entry: SessionEntry): BtwRecord | undefined {
  if (entry.type !== "custom" || entry.customType !== ENTRY_TYPE)
    return undefined;
  const data = entry.data as Partial<BtwRecord> | undefined;
  if (!data || typeof data.id !== "string" || typeof data.title !== "string")
    return undefined;
  if (
    data.location !== "floating" &&
    data.location !== "external" &&
    data.location !== "closed"
  ) {
    return undefined;
  }
  return {
    id: data.id,
    title: data.title,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
    sessionFile:
      typeof data.sessionFile === "string" ? data.sessionFile : undefined,
    location: data.location,
    host:
      data.host === "herdr" || data.host === "cmux" || data.host === "tmux"
        ? data.host
        : undefined,
    target: typeof data.target === "string" ? data.target : undefined,
  };
}

async function focusExternal(
  pi: ExtensionAPI,
  record: BtwRecord,
): Promise<void> {
  if (!record.host || !record.target)
    throw new Error("External session target is unavailable.");
  const command: [string, string[]] =
    record.host === "herdr"
      ? ["herdr", ["agent", "focus", record.target]]
      : record.host === "cmux"
        ? [
            "cmux",
            ["move-surface", "--surface", record.target, "--focus", "true"],
          ]
        : ["tmux", ["select-window", "-t", record.target]];
  const result = await pi.exec(command[0], command[1]);
  if (result.code !== 0)
    throw new Error(
      result.stderr.trim() || result.stdout.trim() || "Focus failed.",
    );
}

export default function btwExtension(pi: ExtensionAPI) {
  const records = new Map<string, BtwRecord>();

  const save = (record: BtwRecord) => {
    records.set(record.id, record);
    pi.appendEntry(ENTRY_TYPE, record);
  };

  pi.on("session_start", (_event, ctx) => {
    records.clear();
    for (const entry of ctx.sessionManager.getEntries()) {
      const record = recordFromEntry(entry);
      if (record) records.set(record.id, record);
    }
  });

  pi.events.on("subagents:interactive:popped-out", (raw: unknown) => {
    const event = raw as InteractiveSession & {
      host?: unknown;
      target?: unknown;
    };
    if (event.owner !== OWNER) return;
    if (
      event.host !== "herdr" &&
      event.host !== "cmux" &&
      event.host !== "tmux"
    )
      return;
    save({
      id: event.id,
      title: event.title,
      createdAt: event.createdAt,
      sessionFile: event.sessionFile,
      location: "external",
      host: event.host,
      target: typeof event.target === "string" ? event.target : undefined,
    });
  });

  pi.events.on("subagents:interactive:closed", (raw: unknown) => {
    const event = raw as InteractiveSession;
    if (event.owner !== OWNER) return;
    const current = records.get(event.id);
    if (current) save({ ...current, location: "closed" });
  });

  pi.registerCommand("btw", {
    description: "Open a persistent read-only side conversation",
    handler: async (args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("BTW requires Pi's TUI mode.", "error");
        return;
      }
      const question =
        args.trim() ||
        (
          await ctx.ui.input(
            "BTW",
            "Ask a side question without changing the parent thread",
          )
        )?.trim();
      if (!question) return;
      const parentSessionFile = ctx.sessionManager.getSessionFile();
      const parentLeafId = ctx.sessionManager.getLeafId();
      if (!parentSessionFile || !parentLeafId) {
        ctx.ui.notify("BTW requires a persisted parent conversation.", "error");
        return;
      }

      try {
        const session = await interactiveRequest<InteractiveSession>(
          pi,
          "spawn",
          {
            owner: OWNER,
            title: titleFor(question),
            prompt: sidePrompt(question),
            cwd: ctx.cwd,
            tools: [...BTW_TOOLS],
            open: true,
            externalHost: currentBtwExternalHost(),
            sessionSeed: {
              kind: "fork",
              parentSessionFile,
              parentLeafId,
            },
          },
          currentBtwExternalHost() ? 45_000 : 10_000,
        );
        save({
          id: session.id,
          title: session.title,
          createdAt: session.createdAt,
          sessionFile: session.sessionFile,
          location: session.host === "herdr" ? "external" : "floating",
          host: session.host,
          target: session.target,
        });
      } catch (error) {
        ctx.ui.notify(
          error instanceof Error ? error.message : String(error),
          "error",
        );
      }
    },
  });

  pi.registerCommand("btw-sessions", {
    description: "List and reopen BTW sessions",
    handler: async (_args, ctx: ExtensionCommandContext) => {
      try {
        const live = await interactiveRequest<InteractiveSession[]>(
          pi,
          "list",
          { owner: OWNER },
        );
        for (const session of live) {
          const current = records.get(session.id);
          records.set(session.id, {
            id: session.id,
            title: session.title,
            createdAt: session.createdAt,
            sessionFile: session.sessionFile,
            location:
              current?.location === "external" ? "external" : "floating",
            host: current?.host,
            target: current?.target,
          });
        }
        const sessions = [...records.values()]
          .filter((record) => record.location !== "closed")
          .sort((a, b) => b.createdAt - a.createdAt);
        if (sessions.length === 0) {
          ctx.ui.notify("No BTW sessions.", "info");
          return;
        }
        const labels = sessions.map((record) => {
          const location =
            record.location === "external"
              ? (record.host ?? "shell")
              : "floating";
          return `${record.title}  ·  ${location}  ·  ${record.id}`;
        });
        const choice = await ctx.ui.select("BTW Sessions", labels);
        if (!choice) return;
        const record = sessions[labels.indexOf(choice)];
        if (!record) return;
        if (record.location === "external") {
          await focusExternal(pi, record);
          return;
        }
        if (!live.some((session) => session.id === record.id)) {
          ctx.ui.notify(
            `BTW session is no longer active. Resume its saved Pi session: ${record.sessionFile ?? "unknown"}`,
            "warning",
          );
          return;
        }
        await interactiveRequest<void>(pi, "open", {
          owner: OWNER,
          id: record.id,
        });
      } catch (error) {
        ctx.ui.notify(
          error instanceof Error ? error.message : String(error),
          "error",
        );
      }
    },
  });
}
