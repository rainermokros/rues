# MCP-RUES Phase 1: Initialization Complete

## Summary

The MCP-RUES server project has been successfully initialized with TypeScript and the MCP SDK. The server provides tools for searching Colombian business registry (RUES) data.

## Project Structure

```
mcp-rues/
├── src/
│   ├── server.ts              # Main MCP server entry point
│   ├── types/
│   │   └── index.ts           # TypeScript type definitions
│   ├── tools/
│   │   ├── search.ts          # search_companies tool
│   │   ├── details.ts         # get_locations tool
│   │   └── company-details.ts # get_company_details & get_companies_by_location
│   └── rues/
│       └── selenium.ts        # RUES scraper implementation
├── dist/                       # Compiled JavaScript
├── package.json
├── tsconfig.json
├── README.md
└── PROJECT_INITIALIZATION.md
```

## MCP Tools Implemented

| Tool | Description |
|------|-------------|
| `search_companies` | Search companies by name, filter by status, group by location |
| `get_locations` | Get companies grouped by municipality/department |
| `get_company_details` | Get detailed company info (general, economic, legal rep, establishments) |
| `get_companies_by_location` | Get companies at a specific location |

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                    MCP Tool Request                         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    Tool Handler                             │
│         (Validates params, returns results)                 │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                  RUES Scraper                               │
│  ┌─────────────────────────────────────────────────────┐  │
│  │ 1. Initialize Selenium + Chrome (headless)          │  │
│  │ 2. Navigate to: rues.org.co/buscar/RM/{NAME}       │  │
│  │ 3. Click search button                              │  │
│  │ 4. Click "Descargar Excel"                          │  │
│  │ 5. Parse Excel via Python + pandas                 │  │
│  │ 6. Return structured data                           │  │
│  └─────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    JSON Response                             │
└─────────────────────────────────────────────────────────────┘
```

## Installation & Usage

### 1. Build the project
```bash
npm run build
```

### 2. Add to Claude Code config

Edit `~/.config/claude-code/config.json`:

```json
{
  "mcpServers": {
    "rues": {
      "command": "node",
      "args": ["/home/bigballs/project/mcp-rues/dist/server.js"]
    }
  }
}
```

### 3. Restart Claude Code and test

Example prompts:
- "Search for companies named Kaizen in RUES"
- "Get locations for Bancolombia companies"
- "Get company details for KAIZEN INSTITUTE COLOMBIA S A S"

## Dependencies

- **@modelcontextprotocol/sdk** - MCP server SDK
- **selenium-webdriver** - Browser automation
- **chromedriver** - Chrome driver
- **xlsx** - Excel parsing (via Python/pandas)
- **cheerio** - HTML parsing

## Next Steps (Phase 2: Optional Optimization)

### Direct API Discovery
Current implementation uses Selenium, which works but is resource-heavy. Potential optimization:

1. **Packet Capture Analysis**
   - Run tcpdump while accessing rues.org.co
   - Identify exact API endpoints and auth flow
   - Reverse-engineer token generation

2. **Direct API Implementation**
   - Replace Selenium with HTTP requests
   - Faster execution, lower resource usage
   - Better for containerized deployment

### Known API Endpoints (from codebase analysis)
```
Base URL: https://ruesapi.rues.org.co
- /api/ConsultasRUES/ConsultaWebRazonSocial (search)
- /api/ConsultasRUES/ConsultaNIT (by NIT)
- /api/v2/ConsultaExpedienteURL (details)
- /token (auth endpoint - requires investigation)
```

## Testing Notes

Before testing with Claude Code, you may need to:
1. Install Chrome/Chromium browser
2. Ensure Python 3 + pandas are available
3. Run `npm run build` after any code changes

## Files Created

| File | Purpose |
|------|---------|
| `package.json` | NPM dependencies |
| `tsconfig.json` | TypeScript configuration |
| `src/server.ts` | MCP server entry point |
| `src/types/index.ts` | Type definitions |
| `src/tools/*.ts` | MCP tool implementations |
| `src/rues/selenium.ts` | RUES scraper |
| `README.md` | Documentation |

---

**Phase 1 Status**: ✅ Complete
**Next Action**: Test with Claude Code
