# MCP-RUES Caching Architecture

## Overview

MCP-RUES now uses **DuckDB** for local caching of RUES data, providing fast results while keeping data fresh through automatic refresh from RUES.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    MCP Tool Request                             │
│                    "search_companies"                           │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                   RuesService (Hybrid)                          │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ 1. Check DuckDB cache                                     │  │
│  │    ├─ Hit? → Refresh from RUES                          │  │
│  │    └─ Miss? → Full RUES scrape                          │  │
│  │ 2. Update DuckDB with fresh data                         │  │
│  │ 3. Return results                                       │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                    DuckDB Cache                                │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ Table: companies                                         │  │
│  │ - nit (PK)                                               │  │
│  │ - razon_social                                          │  │
│  │ - categoria, sigla, estado                              │  │
│  │ - search_terms[] (for fuzzy matching)                    │  │
│  │ - details (JSON with all tab data)                       │  │
│  │ - cached_at, ttl (1 year)                                │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow

### Cache Miss (First Search)
```
User → Service → DuckDB (not found)
                  ↓
               RUES Scraper (full scrape)
                  ↓
               DuckDB (populate cache)
                  ↓
               User
```

### Cache Hit (Subsequent Searches)
```
User → Service → DuckDB (found)
                  ↓
               RUES Scraper (refresh only)
                  ↓
               DuckDB (update cache)
                  ↓
               User
```

## RUES Data Captured

When scraping RUES, we capture **all 4 tabs**:

| Tab | Fields |
|-----|--------|
| **General** | NIT, registration number, chamber of commerce, status, address, phone, email |
| **Económica** | CIIU code, economic activity, start date |
| **Representante** | Legal rep name, document type/number, position |
| **Establecimientos** | All establishment addresses |

This complete data is stored as JSON in DuckDB's `details` column.

## Cache Schema

```sql
CREATE TABLE companies (
  nit VARCHAR PRIMARY KEY,
  razon_social VARCHAR NOT NULL,
  categoria VARCHAR,
  sigla VARCHAR,
  municipio_departamento VARCHAR,
  estado VARCHAR,
  search_terms VARCHAR[],  -- ["KAIZEN", "INSTITUTE", "COLOMBIA"]
  cached_at TIMESTAMP,
  ttl TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '365 days'),
  details JSON  -- Full scraped data with all tabs
);

-- Indexes for fast lookup
CREATE INDEX idx_razon_social ON companies(razon_social);
CREATE INDEX idx_search_terms ON companies USING search_terms(search_terms);
CREATE INDEX idx_estado ON companies(estado);
```

## Performance Benefits

| Scenario | Without Cache | With Cache |
|----------|--------------|------------|
| First search | ~30s (Selenium) | ~30s (populates cache) |
| Same search again | ~30s | ~2-5s (refresh only) |
| Location grouping | ~30s | <1s (from cache) |
| Company details | ~20s | <1s (if cached) |

## Cache Management

### TTL Strategy
- **Default TTL**: 1 year (company data rarely changes)
- **Auto-refresh**: On every cache hit, data is refreshed from RUES
- **Manual clear**: Use `clearCache()` method

### Cache Location
```
/tmp/rues-cache/rues.db
```

### Query Cache Directly
```bash
duckdb /tmp/rues-cache/rues.db
```

```sql
-- Search by company name
SELECT razon_social, nit, estado
FROM companies
WHERE LOWER(razon_social) LIKE '%kaizen%';

-- Get companies by state
SELECT razon_social, estado
FROM companies
WHERE estado = 'ACTIVA'
LIMIT 10;

-- Get detailed info (JSON)
SELECT razon_social, details
FROM companies
WHERE nit = '900770772-5';
```

## MCP Tools (Updated)

All tools now use the caching layer:

| Tool | Description |
|------|-------------|
| `search_companies` | Search with cache auto-refresh |
| `get_locations` | Location groups from cache |
| `get_company_details` | Full details with all tabs (cached) |
| `get_companies_by_location` | Filter by location (cached) |

## Testing

Run the cache test:
```bash
node test-cache.js
```

This demonstrates:
1. Initial search (cache miss → RUES)
2. Same search (cache hit → refresh)
3. Location grouping (from cache)
4. Company details (from RUES → cached)

## Files Added

| File | Purpose |
|------|---------|
| `src/rues/cache.ts` | DuckDB cache layer |
| `src/rues/service.ts` | Hybrid service (cache + scraper) |
| `test-cache.js` | Cache demonstration test |

---

*The caching architecture ensures minimal RUES queries while keeping data fresh through automatic refresh on cache hits.*
