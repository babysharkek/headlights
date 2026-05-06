# Interstellar

A Node.js/Express web proxy application (Interstellar Network) migrated from Vercel to Replit.

## Architecture

- **Runtime**: Node.js 20 (ESM modules)
- **Framework**: Express.js + bare-server-node (WebSocket proxy)
- **Port**: 5000 (Replit webview)
- **Entry point**: `index.js`

## Key Files

- `index.js` — Main server: Express app + bare server for proxying
- `config.js` — App config (password protection toggle, users)
- `Masqr.js` — Domain masking module (currently disabled)
- `static/` — Static frontend assets

## Running

```
node index.js
```

The workflow "Start application" is configured to run `node index.js` on port 5000.

## Configuration

Edit `config.js` to:
- Enable password protection: set `challenge: true`
- Add users: `username: 'password'` pairs

## Notes

- `Masqr.js` integration is commented out in `index.js` (optional domain masking)
- Asset caching via `/e/` routes with 30-day TTL
- Bare server mounted at `/ca/` for WebSocket proxy support
