# COSMIND studio (engine v3)

A local page for the producer: every video, its phases, what is waiting for you, the latest cut in a phone frame,
all media and documents, and your feedback history.

    npm run studio            (or: python3 ui/server.py --port 4317)
    open http://127.0.0.1:4317

- **Approve** and **Send note** write to `videos/<id>/inbox.jsonl`. Nothing else in the repo is changed by the page.
- Claude picks messages up with `python3 tools/inbox.py`, acts on them, logs your words verbatim in `feedback.md`
  (as for a chat reply), and marks each one handled with `python3 tools/inbox.py --done <id> <message-id> --reply "…"`.
  The page shows "Claude picked it up" and the reply.
- The page refreshes itself every 5 s, so new previews and phase changes appear on their own.
- The server listens on 127.0.0.1 only and serves files from `videos/` and `assets/fonts/` only. Standard library
  Python, no install.
- **New video** runs `tools/new_video.py` and puts the title and your ideas in the inbox (action `create`). Claude
  starts Phase 00 from that message.
- **Move to trash** moves the folder to `trash/` (git-ignored) and **Restore** moves it back. Nothing is deleted, and a
  trashed video keeps its number. It is refused while that video is rendering. `ui/manage.*` is the same in both repos.
