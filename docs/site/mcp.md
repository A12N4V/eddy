nav: MCP server
title: EDDY MCP server: let an agent build and test models
desc: Set up the EDDY Model Context Protocol server, then build, simulate, fit and optimise complex-systems models from an agent. Full reference for every tool and its inputs.
lede: The same engine without the window. An agent can build a model, run it, check it, and hand you a link that opens on the canvas.

## Set it up {#setup}

You need Node.js 22 or later. There is nothing to install besides the repository.

```bash
git clone https://github.com/A12N4V/eddy
```

Add the server to your client's settings:

```json
{
  "mcpServers": {
    "eddy": {
      "command": "node",
      "args": ["/path/to/eddy/mcp/server.mjs"],
      "env": { "EDDY_URL": "https://a12n4v.github.io/eddy/" }
    }
  }
}
```

`EDDY_URL` is where links to models open. Without it they point to `http://localhost:8766/`. Clients that read `.mcp.json` find the server by themselves when they start in the repository.

## A first session {#session}

An agent that is asked for a savings model makes four calls.

1. **Look up** the blocks it needs with `eddy_describe_type`.
2. **Build** the model from a short description.
   ```json
   {
     "title": "Savings",
     "nodes": [
       { "key": "rate", "type": "param", "props": { "name": "rate", "value": 0.05, "min": 0, "max": 0.2 } },
       { "key": "savings", "type": "stock", "props": { "name": "savings", "init": "1000" } },
       { "key": "interest", "type": "flow", "props": { "name": "interest", "eq": "rate * savings", "to": "savings" } }
     ],
     "links": [
       { "from": "rate", "to": "interest", "sign": "+" },
       { "from": "savings", "to": "interest", "sign": "+" }
     ]
   }
   ```
   The reply holds the finished document and a list of `problems`. An empty list means that every link is allowed.
3. **Run** it with `eddy_simulate`. For each series it returns the last, lowest and highest value, whether it settled, and its period if it swings.
4. **Share** it with `eddy_open_url`, or write a file with `eddy_save`.

## Which model a tool acts on {#input}

Most tools take one of these four:

| Input | What it is |
| --- | --- |
| `template` | The name of a finished model |
| `spec` | A short description, as in the session above |
| `doc` | A whole document, as returned by `eddy_build` |
| `path` | A `.eddy.json` file on this computer |

## All tools {#tools}

{{tools}}

## The skill {#skill}

`skills/eddy/SKILL.md` teaches an agent the order of work: find the blocks, copy the wiring of the nearest template, build, check, then lay out the canvas so a person can read it. Copy the folder into your agent's skills.
