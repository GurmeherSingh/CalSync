# OpenClaw tool integration

CalSync exposes an HTTP API in `src/server.js`. You can register these endpoints as tools in OpenClaw so the agent can:

- poll Canvas for new assignments
- list assignments
- set up assignment folders
- run allowed local commands in assignment folders
- stub time-blocking

Suggested tool mappings:

- `calsync_poll` -> `POST http://localhost:3210/poll`
- `calsync_assignments` -> `GET http://localhost:3210/assignments`
- `calsync_new_assignments` -> `GET http://localhost:3210/assignments/new`
- `calsync_setup_assignment` -> `POST http://localhost:3210/assignments/{id}/setup`
- `calsync_run_command` -> `POST http://localhost:3210/assignments/{id}/run`
- `calsync_timeblock` -> `POST http://localhost:3210/assignments/{id}/timeblock`
