# pi-btw

Persistent, read-only side conversations for [Pi](https://github.com/earendil-works/pi-mono).

## Requirements

Install the current `pi-subagents` package first; `pi-btw` uses its isolated interactive-session and external-host runtime.

```bash
pi install git:github.com/Yeshwanthyk/pi-subagents
pi install git:github.com/Yeshwanthyk/pi-btw
```

Reload an existing Pi session with `/reload`.

## Commands

```text
/btw <question>  Open a new side conversation
/btw-sessions    List and reopen BTW sessions
```

BTW sessions inherit the active parent conversation but use a strict read/research-only tool allowlist. They never appear in `/subagents` and never inject results into the parent conversation.

When Pi runs inside Herdr, `/btw` creates and focuses a new interactive Herdr tab before starting the first BTW turn. Elsewhere it retains the floating takeover UI. `/btw-sessions` focuses an existing external tab or reopens a floating session.
