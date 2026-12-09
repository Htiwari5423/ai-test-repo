# Multi-AI Dev

Requirements agent -> Planner -> Developer -> Reviewer -> **your approval** -> branch + PR on GitHub.

    npm install
    cp .env.example .env   # add your keys
    npm start              # http://localhost:3000 (Node 18+)

Open the Agents panel to change each agent's OpenRouter model and instructions. Config is saved to config.json.
Keys stay on the server; the browser never sees them.
