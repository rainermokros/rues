/**
 * MCP Tool: Search Companies (with DuckDB caching)
 */

import { SearchParams } from '../types/index.js';
import { createService } from '../rues/service.js';

/**
 * Search companies tool handler with caching
 */
export async function searchCompaniesHandler(params: SearchParams): Promise<string> {
  const service = createService();

  try {
    console.error(`[RUES] Searching for companies: ${params.companyName}`);

    // Service handles caching automatically
    const companies = await service.searchCompanies(
      params.companyName,
      params.filterActive !== false
    );

    console.error(`[RUES] Found ${companies.length} companies`);

    let result: any = {
      success: true,
      searchQuery: params.companyName,
      totalResults: companies.length,
      source: 'cache', // Will be updated to 'rues' if cache miss
    };

    // Group by location if requested
    if (params.groupByLocation && companies.length > 0) {
      const locations = await service.groupByLocation(params.companyName);
      result.locations = locations;
    }

    result.companies = companies;

    return JSON.stringify(result, null, 2);
  } catch (error: any) {
    console.error('[RUES] Error:', error.message);
    return JSON.stringify({
      success: false,
      error: error.message,
      searchQuery: params.companyName,
    }, null, 2);
  } finally {
    await service.cleanup();
  }
}

/**
 * Tool definition for search_companies
 */
export const searchCompaniesTool = {
  name: 'search_companies',
  description: `Search for companies in the Colombian Business Registry (RUES) by company name.

This tool uses DuckDB caching for fast results. If data exists in cache, it refreshes from RUES.
If cache miss, it performs full RUES scrape.

Returns a list of companies with:
- NIT (Tax ID number)
- Razón Social (Legal name)
- Categoría (Company category)
- Sigla (Abbreviation)
- Municipio/Departamento (Location)
- Estado (Status)

Use partial company names for best results.`,
  inputSchema: {
    type: 'object',
    properties: {
      companyName: {
        type: 'string',
        description: 'Company name or partial name to search (e.g., "Kaizen", "Bancolombia")',
      },
      filterActive: {
        type: 'boolean',
        description: 'Filter to show only active companies (Estado = ACTIVA)',
        default: true,
      },
      groupByLocation: {
        type: 'boolean',
        description: 'Group results by location and include location counts',
        default: false,
      },
    },
    required: ['companyName'],
  },
};
