# MCP-RUES Project Initialization

## Project Overview

**MCP-RUES** - A Model Context Protocol (MCP) server for querying the Colombian Business Registry (RUES - Registro Único Empresarial y Social).

**Goal:** Create an MCP server that encapsulates RUES company search functionality, enabling AI assistants to query Colombian business information.

---

## Codebase Analysis Summary

### Source Directory
`/home/bigballs/project/MCP server/mcp-search/`

### Key Findings

#### 1. RUES Website Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    RUES.ORG.CO Architecture                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  FRONTEND: React SPA (Single Page Application)                  │
│  ├─ Served from: https://rues.org.co/                           │
│  ├─ Main JS: https://d1ubo22jqmjd7v.cloudfront.net/main.*.js   │
│  └─ Entry point: <div id="app"></div> (client-side rendering)   │
│                                                                  │
│  BACKEND API: ASP.NET Web API                                   │
│  ├─ Base URL: https://ruesapi.rues.org.co                       │
│  ├─ Requires: Authentication (Bearer token)                    │
│  └─ Discovered endpoints (from rues_chunk_372.js):              │
│      - /api/ConsultasRUES/ConsultaWebRazonSocial                │
│      - /api/ConsultasRUES/ConsultaNIT                           │
│      - /api/v2/ConsultaExpedienteURL                            │
│      - /api/Rnt/Detalle                                         │
│      - /api/ListarDepto                                         │
│                                                                  │
│  SEARCH URL PATTERN:                                            │
│  └─ https://rues.org.co/buscar/RM/{URL_ENCODED_COMPANY_NAME}   │
│      Example: /buscar/RM/KAIZEN%20INSTITUTE                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### 2. Current Implementation (Selenium-Based)

The existing codebase uses **Selenium + Chrome** to:
1. Navigate to search URL
2. Click search button
3. Click "Descargar Excel" button
4. Wait for file download
5. Parse Excel with pandas
6. Scrape detail pages (tabs: General, Económica, etc.)

**Dependencies:**
- selenium
- webdriver-manager
- pandas
- openpyxl
- beautifulsoup4

**Key Files:**
- `rues_unified.py` - Core scraping functions
- `rues_agent.py` - Streamlit UI
- `rues_linkedin_workflow.py` - CLI workflow

---

## Challenge: Eliminating Selenium

### Why Eliminate Selenium?
1. **Performance:** HTTP requests are faster than browser automation
2. **Reliability:** No browser crashes, driver issues
3. **Deployment:** Easier to deploy in containerized environments
4. **Resources:** Lower CPU/memory usage

### Analysis Results

#### Direct API Access Attempts

| Endpoint | Auth Required | Status |
|----------|---------------|--------|
| `/api/ConsultasRUES/ConsultaWebRazonSocial` | Yes | 401 Unauthorized |
| `/api/ConsultasRUES/ConsultaNIT` | Yes | 404 Not Found |
| Token endpoint (`/token`) | N/A | 400 Bad Request |

#### Key Discovery
The website uses **OAuth2 Bearer token authentication**, but:
- Token generation method not yet discovered
- Token not in cookies
- Token endpoint exists but returns 400 with various parameters

### Hybrid Approach Options

```
┌─────────────────────────────────────────────────────────────────┐
│                  MCP Server Architecture Options                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  OPTION 1: Selenium-Based (Current Approach)                    │
│  ├─ Pros: Works reliably, no auth needed                        │
│  ├─ Cons: Heavy, slow, requires Chrome driver                   │
│  └─ Use case: Initial implementation                            │
│                                                                  │
│  OPTION 2: Direct API (Optimal Goal)                            │
│  ├─ Pros: Fast, lightweight, no browser                         │
│  ├─ Cons: Requires auth token discovery                         │
│  └─ Use case: Future enhancement                                │
│                                                                  │
│  OPTION 3: Hybrid (Recommended)                                 │
│  ├─ Pros: Best of both, graceful fallback                       │
│  ├─ Implementation:                                             │
│  │   1. Try direct API first                                    │
│  │   2. Fallback to Selenium for token generation               │
│  │   3. Cache tokens for subsequent requests                    │
│  └─ Use case: Production deployment                            │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## MCP Server Design

### Server Structure

```
mcp-rues/
├── src/
│   ├── server.ts           # MCP server entry point
│   ├── tools/
│   │   ├── search.ts       # Company search tool
│   │   ├── details.ts      # Company details tool
│   │   └── excel.ts        # Excel download tool
│   ├── rues/
│   │   ├── api.ts          # Direct API client
│   │   ├── selenium.ts     # Selenium fallback
│   │   └── parser.ts       # Excel/HTML parsing
│   └── types.ts            # TypeScript types
├── package.json
├── tsconfig.json
└── README.md
```

### MCP Tools Definition

```typescript
{
  name: "search_companies",
  description: "Search for companies in RUES by name",
  inputSchema: {
    type: "object",
    properties: {
      company_name: {
        type: "string",
        description: "Company name to search (e.g., 'Kaizen')"
      },
      filter_active: {
        type: "boolean",
        description: "Filter only active companies",
        default: true
      }
    },
    required: ["company_name"]
  }
}

{
  name: "get_company_details",
  description: "Get detailed information for a specific company",
  inputSchema: {
    type: "object",
    properties: {
      nit: {
        type: "string",
        description: "NIT (company ID number)"
      },
      company_name: {
        type: "string",
        description: "Full company name"
      }
    },
    required: ["nit"]
  }
}

{
  name: "get_locations",
  description: "Get grouped locations for search results",
  inputSchema: {
    type: "object",
    properties: {
      company_name: {
        type: "string",
        description: "Company name to search"
      }
    },
    required: ["company_name"]
  }
}
```

---

## Implementation Roadmap

### Phase 1: Foundation (Selenium-based MVP)
- [ ] Initialize TypeScript MCP server project
- [ ] Implement Selenium-based company search
- [ ] Implement Excel download and parsing
- [ ] Create MCP tool definitions
- [ ] Test with Claude Code

### Phase 2: Optimization (Direct API Discovery)
- [ ] Use packet capture (tcpdump) during Selenium session
- [ ] Reverse-engineer token generation
- [ ] Implement direct API client
- [ ] Benchmark performance vs Selenium

### Phase 3: Production Ready
- [ ] Implement caching layer
- [ ] Add error handling and fallbacks
- [ ] Docker containerization
- [ ] Documentation and examples

---

## Next Steps

1. **Initialize MCP Server Project**
   - Set up TypeScript + Node.js project
   - Install MCP SDK dependencies
   - Create basic server structure

2. **Port Core RUES Functions**
   - Convert Python Selenium code to TypeScript
   - Implement Excel parsing with Node.js libraries
   - Create tool handlers

3. **Token Discovery (Optional)**
   - Use browser DevTools or packet capture
   - Reverse-engineer authentication flow
   - Implement token caching

---

## Research Questions for Token Discovery

1. Does the token endpoint require specific credentials?
2. Is the token generated client-side using crypto?
3. Are there public/guest endpoints that don't require auth?
4. Can we capture a valid token from a browser session?

**Recommended Next Action:** Run tcpdump while manually accessing rues.org.co in a browser to capture the exact API requests and headers.

---

*Document Version: 1.0*
*Date: 2025-02-15*
*Status: Initialization Complete*
