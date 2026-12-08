# Agent Run UI

A small frontend for visualizing autonomous agent runs, backed by a minimal Express API.

## Requirements

- Node.js 18+

## Installation

```sh
npm install
```

## Configuration

Copy `.env.example` to `.env` and adjust if needed:

```sh
cp .env.example .env
```

## Run

```sh
npm start
```

Then open `http://localhost:3000` in your browser.

## API

- `POST /run` — start a new run with `{ repo, prompt }`
- `GET /run/:id` — poll run status and log
- `POST /act` — send `{ runId, action }` where action is `approve`, `revise`, or `reject`
