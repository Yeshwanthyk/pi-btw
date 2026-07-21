# pi-btw

Persistent, read-only side conversations for [Pi](https://github.com/earendil-works/pi-mono).

## Requirements

Install the current `pi-subagents` package first; `pi-btw` uses its isolated interactive-session runtime and floating takeover UI.

```bash
pi install git:github.com/Yeshwanthyk/pi-subagents
pi install git:github.com/Yeshwanthyk/pi-btw
```

Reload an existing Pi session with `/reload`.

## Commands

```text
/btw <question>  Open a new floating side conversation
/btw-sessions    List and reopen BTW sessions
```

BTW sessions inherit the active parent conversation but use a strict read/research-only tool allowlist. They never appear in `/subagents` and never inject results into the parent conversation.

Inside a floating BTW session:

```text
o    Move the session into the current Herdr tab host, cmux workspace, or tmux session
Esc  Return to the parent session
```

Pop-out uses only the host Pi currently runs inside. The floating runtime is disposed before the same session file is opened externally.
