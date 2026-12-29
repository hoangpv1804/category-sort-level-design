# Category Sort — Cloudflare Worker (Remote MCP + Web Cloud Sync)

100% Free-tier **Cloudflare Worker** that exposes:
- **`POST /mcp`** — Remote MCP Server (Streamable HTTP / JSON-RPC 2.0) usable by **Antigravity**, **Claude Desktop**, and **Claude Code** from **any device** without cloning the repo.
- **`GET /api/levels`**, **`PUT /api/levels/:id`**, **`DELETE /api/levels/:id`** — Live sync API for the Web Level Editor's **☁ Cloud** button and **Save** button.
- Every edit commits atomically (`js/builtinLevels.js` + `data/levels/<levelName>.json`) onto the **`deploy`** branch on GitHub.

---

## Deploy in 3 Minutes (100% Free, No Credit Card)

### 1. Create a GitHub Fine-grained Personal Access Token
1. Go to GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Select **Only select repositories** → `hoangpv1804/category-sort-level-design`.
3. Under **Repository permissions**, set **Contents** to **Read and write**.
4. Copy the generated token (`github_pat_...`).

### 2. Deploy to Cloudflare Workers
Run in `d:\Projects\category-sort-level-design\mcp\worker`:

```powershell
cd d:\Projects\category-sort-level-design\mcp\worker

# 1. Sign in to Cloudflare (opens browser, free account)
npx wrangler login

# 2. Set GitHub token secret (paste your github_pat_...)
npx wrangler secret put GITHUB_TOKEN

# 3. (Recommended) Set an API key to protect your MCP & Web Save endpoints
npx wrangler secret put API_KEY

# 4. Deploy!
npx wrangler deploy
```

Wrangler will output your live HTTPS URL, e.g.:
```text
https://category-sort-level-mcp.<your-subdomain>.workers.dev
```

Verify it works:
```text
https://category-sort-level-mcp.<your-subdomain>.workers.dev/api/health
```

---

## Connect from Any Device

### 1. Web Level Editor (GitHub Pages or Local)
1. Open the Web Editor (`https://hoangpv1804.github.io/category-sort-level-design/`).
2. Click **☁ Cloud** in the top bar.
3. Paste your Worker Base URL (`https://category-sort-level-mcp.<your-subdomain>.workers.dev`) and your `API_KEY` (if set).
4. Click **Connect & Sync**.
   - Loading the page now pulls the latest levels live from the `deploy` branch.
   - Clicking **Save** (`Ctrl+S`) commits straight to `deploy` on GitHub.
   - A save based on an old version of a level is refused with HTTP 409 and the editor asks which version to keep.

### 2. Antigravity (`~/.gemini/antigravity/mcp_config.json`)
```json
{
  "mcpServers": {
    "category-sort-level-design": {
      "serverUrl": "https://category-sort-level-mcp.<your-subdomain>.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_API_KEY>"
      }
    }
  }
}
```

### 3. Claude Code (CLI)
```bash
claude mcp add --transport http category-sort-level-design https://category-sort-level-mcp.<your-subdomain>.workers.dev/mcp --header "Authorization: Bearer <YOUR_API_KEY>"
```

### 4. Claude Desktop (`claude_desktop_config.json`)
Via `mcp-remote` (if your Claude Desktop version uses stdio bridges for remote HTTP):
```json
{
  "mcpServers": {
    "category-sort-level-design": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://category-sort-level-mcp.<your-subdomain>.workers.dev/mcp",
        "--header",
        "Authorization: Bearer <YOUR_API_KEY>"
      ]
    }
  }
}
```
