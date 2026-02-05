# CalSync

CalSync is a chat-first Canvas assistant designed to reduce course-hopping. It pulls assignments across all courses, surfaces "what's new," and can take local actions like creating folders, generating starter files, and running approved commands.

## Quick start

1. Copy the config:
   - `calsync.config.example.json` → `calsync.config.json`
2. Update:
   - `canvasBaseUrl` (your Canvas domain)
   - `canvasApiToken` (Canvas API token)
   - `projectRoot` (where assignment folders go)
   - `allowedCommands` (safe allowlist for local commands)
3. Run a poll:
   - `npm run poll`
4. Start the API server:
   - `npm run dev`

## Environment variables (optional)

- `CANVAS_BASE_URL`
- `CANVAS_API_TOKEN`
- `CALSYNC_CONFIG` (path to config file)

Env vars override values from `calsync.config.json`.

## API endpoints

Base URL: `http://localhost:3210`

- `GET /health` -> status check
- `POST /poll` -> poll Canvas once and update state
- `GET /assignments` -> list known assignments
- `GET /assignments/new` -> list assignments detected in last poll
- `POST /assignments/:id/setup` -> create local folder + starter file
- `POST /assignments/:id/run` -> run a command in the assignment folder
- `POST /assignments/:id/timeblock` -> stub for calendar integration

Example:
```
curl -X POST http://localhost:3210/poll
```

## OpenClaw integration (suggested)

- Use the API as a tool endpoint from OpenClaw.
- Expose tool calls like:
  - "list new assignments"
  - "setup assignment folder"
  - "run command in assignment"
  - "block time for assignment"

This keeps CalSync focused on Canvas + local actions while OpenClaw handles chat and autonomy.
