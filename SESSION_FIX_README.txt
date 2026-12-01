Z STAR TRADER - SESSION REPAIR

Fix included:
- Login sessions are now stored in data.json with a 30-day expiry.
- Restarting the Node server no longer invalidates a user's active login token.
- /api/me and dashboard passkey activation continue to resolve the same registered account after restart.
- Deleting a user also revokes all saved sessions for that user.

IMPORTANT:
1. Stop every old Z Star Trader server window/process before starting this build.
2. Keep your existing data.json; do not delete it. The server automatically adds the sessions field when loading older data.
3. Extract this ZIP into a NEW folder and run start.bat.
4. If the browser still shows the old error once, use Logout, then login again with the same registered Gmail and password. After that, the session persists across server restarts.
5. Do not run two copies on port 3100 simultaneously.

This repair was tested with a register -> server restart -> /api/me request using the same token. Node syntax check passed.
