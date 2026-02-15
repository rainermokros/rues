# MCP-RUES Installation Guide

Model Context Protocol (MCP) server for querying the Colombian Business Registry (RUES - Registro Único Empresarial y Social).

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Available Tools](#available-tools)
- [Optional: Install SKILL](#optional-install-skill-for-quick-commands)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software

1. **Node.js 18+**
   ```bash
   node --version  # Should be v18 or higher
   ```

2. **Chrome/Chromium Browser** (for Selenium)
   - Chrome: https://www.google.com/chrome/
   - Chromium: https://www.chromium.org/

3. **Python 3 + pandas** (for Excel parsing)
   ```bash
   python3 --version
   pip3 install pandas openpyxl
   ```

### Verify ChromeDriver

```bash
# Check if chromedriver is available
chromedriver --version

# If not installed, install it:
# Ubuntu/Debian:
sudo apt-get install chromium-chromedriver

# macOS (with Homebrew):
brew install chromedriver
```

---

## Installation

### Step 1: Clone the Repository

```bash
# Clone from GitHub
git clone https://github.com/rainermokros/rues.git
cd rues

# Or download and extract
# https://github.com/rainermokros/rues/archive/refs/heads/main.zip
```

### Step 2: Install Node.js Dependencies

```bash
npm install
```

This will install:
- `@modelcontextprotocol/sdk` - MCP server framework
- `duckdb` - Local database caching
- `selenium-webdriver` - Browser automation
- `xlsx` - Excel processing
- `cheerio` - HTML parsing

### Step 3: Build the Project

```bash
npm run build
```

This compiles the TypeScript code to `dist/server.js`.

### Step 4: Verify Installation

```bash
# Test the server manually
node dist/server.js
```

Press `Ctrl+C` to stop the server.

---

## Configuration

### For Claude Code (CLI)

Edit your Claude Code configuration file:

**Linux/macOS:** `~/.config/claude-code/config.json`
**Windows:** `%APPDATA%\claude-code\config.json`

Add the following:

```json
{
  "mcpServers": {
    "rues": {
      "command": "node",
      "args": ["~/rues/dist/server.js"],
      "env": {
        "RUES_HEADLESS": "true",
        "RUES_TIMEOUT": "30000",
        "RUES_DOWNLOAD_DIR": "/tmp/rues-downloads",
        "RUES_CACHE_DIR": "/tmp/rues-cache"
      }
    }
  }
}
```

**Important:** Update the path `~/rues/dist/server.js` to match your actual project location. To find the full path:

```bash
# From your project directory:
pwd
# Example output: /home/username/rues
# Then use: /home/username/rues/dist/server.js
```

### For Claude Desktop (App)

Edit your Claude Desktop configuration file:

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

Add the same configuration as above.

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `RUES_HEADLESS` | Run Chrome in headless mode (no GUI) | `true` |
| `RUES_TIMEOUT` | Request timeout in milliseconds | `20000` |
| `RUES_DOWNLOAD_DIR` | Excel download directory | `/tmp/rues-downloads` |
| `RUES_CACHE_DIR` | DuckDB cache directory | `/tmp/rues-cache` |

---

## Usage

### Restart Claude

After configuring the MCP server, restart Claude Code or Claude Desktop to load the new server.

### Available Tools

Once connected, you can use these tools in your conversation with Claude:

#### 1. `search_companies`
Search for companies by name.

**Parameters:**
- `companyName` (string, required): Company name or partial name
- `filterActive` (boolean, optional): Filter only active companies (default: true)
- `groupByLocation` (boolean, optional): Group results by location (default: false)

**Example:**
```
Search for companies named "Kaizen" that are active
```

#### 2. `get_locations`
Get companies grouped by location for a search term.

**Parameters:**
- `companyName` (string, required): Company name to search

**Example:**
```
Show me the locations of companies named "Kaizen"
```

#### 3. `get_company_details`
Get detailed information for a specific company.

**Parameters:**
- `nit` (string, optional): Company NIT (Tax ID)
- `companyName` (string, optional): Full company legal name

**Example:**
```
Get detailed information for company with NIT 900770772
```

#### 4. `get_companies_by_location`
Get companies at a specific location.

**Parameters:**
- `companyName` (string, required): Company name to search
- `location` (string, required): Full location name

**Example:**
```
Get companies named "Kaizen" in "BOGOTA, D.C. / BOGOTA"
```

---

## Example Conversations

### Basic Search

```
You: Search for companies called "Kaizen"

Claude: I'll search for companies named "Kaizen" in the RUES database.

[Uses search_companies tool]

Found 119 companies matching "Kaizen". Here are some results:
- KAIZEN INSTITUTE COLOMBIA S A S (NIT: 900770772)
- KAIZEN S.A.S (NIT: 901465503)
- KAIZEN GROUP S.A.S. EN LIQUIDACION (NIT: 900456887)
...
```

### Get Company Details

```
You: Get detailed information for KAIZEN INSTITUTE COLOMBIA S A S

Claude: I'll fetch the detailed information for this company.

[Uses get_company_details tool]

**Company Details:**
- NIT: 900770772
- Legal Name: KAIZEN INSTITUTE COLOMBIA S A S
- Category: SERVICIOS INTEGRALES PROFESIONALES
- Location: BOGOTA, D.C. / BOGOTA
- Status: ACTIVA
...
```

### Group by Location

```
You: Show me Kaizen companies grouped by location

Claude: I'll group the Kaizen companies by their location.

[Uses get_locations tool]

**Companies by Location:**
- BOGOTA, D.C. / BOGOTA: 45 companies
- MEDELLIN / ANTIOQUIA: 12 companies
- CALI / VALLE: 8 companies
...
```

---

## Optional: Install SKILL for Quick Commands

The repository includes a **SKILL.md** file that provides convenience shortcuts for common RUES searches. This is optional but recommended for easier usage.

### Install the SKILL

```bash
# Copy SKILL.md to your Claude Code skills directory
mkdir -p ~/.config/claude-code/skills
cp SKILL.md ~/.config/claude-code/skills/rues.md

# Restart Claude Code to load the SKILL
```

### Using the SKILL

Once installed, you can use quick shortcuts:

```
/rues Kaizen
/rues Bancolombia
/rues-details 900770772
/rues-locations Grupo Nutresa
```

### SKILL Features

- **Quick Search** - Type company names directly without extra commands
- **Details Lookup** - Get full company information with NIT
- **Location Analysis** - See geographic distribution
- **Smart Suggestions** - Automatic alternatives and error handling

---

## Caching

The MCP-RUES server uses DuckDB for local caching:

- **First search:** Downloads Excel from RUES (~30 seconds)
- **Subsequent searches:** Uses cached data, refreshes from RUES
- **Cache location:** `/tmp/rues-cache/rues.db` (or `RUES_CACHE_DIR`)
- **Cache TTL:** 1 year (companies are refreshed on each search)

### Clear Cache

To clear the cache and force a fresh download:

```bash
rm -rf /tmp/rues-cache
# Or if using custom directory:
rm -rf "$RUES_CACHE_DIR"
```

---

## Troubleshooting

### Server Not Starting

**Problem:** Claude doesn't show the RUES tools.

**Solution:**
1. Verify the path to `dist/server.js` is correct in your config
2. Check that the server starts manually: `node dist/server.js`
3. Check Claude's logs for errors
4. Restart Claude after config changes

### Chrome/ChromeDriver Issues

**Problem:** Selenium can't find or connect to Chrome.

**Solution:**
```bash
# Check Chrome is installed
google-chrome --version

# Check ChromeDriver is installed
chromedriver --version

# Ensure versions match
```

### Python/pandas Not Found

**Problem:** Excel parsing fails with Python errors.

**Solution:**
```bash
pip3 install pandas openpyxl
```

### Permission Errors

**Problem:** Can't write to download/cache directories.

**Solution:**
```bash
# Create directories with proper permissions
mkdir -p /tmp/rues-downloads
mkdir -p /tmp/rues-cache
chmod 755 /tmp/rues-downloads /tmp/rues-cache
```

### Port Already in Use

**Problem:** MCP server port conflict.

**Solution:** The MCP SDK uses stdio for communication, so port conflicts shouldn't occur. If you see this error, it may be from Chrome's remote debugging port. Try setting:

```bash
export RUES_HEADLESS=true
```

---

## Development

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
node test-nit-format.js

# Run with verbose output
node test-final.js
```

### Watching for Changes

```bash
npm run watch
```

### Building

```bash
npm run build
```

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      MCP Server                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Tools Layer (4 MCP tools)                                   │
│  ├─ search_companies                                        │
│  ├─ get_locations                                           │
│  ├─ get_company_details                                     │
│  └─ get_companies_by_location                               │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Service Layer                                               │
│  └─ RuesService (hybrid cache + scraper)                    │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Cache Layer                                                 │
│  └─ DuckDB (local JSON database)                            │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Scraper Layer                                              │
│  └─ Selenium + Chrome (Excel download + pandas parsing)    │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## Security & Privacy

- All data is stored locally in DuckDB
- No data is sent to external servers (except rues.org.co)
- Excel files are deleted after parsing
- Chrome runs in headless mode by default

---

## Performance

| Operation | Time |
|-----------|------|
| Initial search (cache miss) | ~30s (Selenium + download) |
| Subsequent searches (cache hit) | ~30s (refresh from RUES) |
| Direct cache query | <1s (future enhancement) |

---

## License

MIT

---

## Support

For issues or questions:
1. Check the Troubleshooting section above
2. Review test files for usage examples
3. Check server logs: `node dist/server.js` (manual run)

---

**Last Updated:** 2025-02-15
**Version:** 0.1.0
