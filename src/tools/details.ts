/**
 * MCP Tool: Get Locations (with DuckDB caching)
 */

import { createService } from '../rues/service.js';

/**
 * Get locations tool handler with caching
 */
export async function getLocationsHandler(params: { companyName: string }): Promise<string> {
  const service = createService();

  try {
    console.error(`[RUES] Getting locations for: ${params.companyName}`);

    // Service handles caching automatically
    const locations = await service.groupByLocation(params.companyName);

    // Also get company count
    const companies = await service.searchCompanies(params.companyName, true);

    return JSON.stringify({
      success: true,
      searchQuery: params.companyName,
      totalCompanies: companies.length,
      locations: locations,
    }, null, 2);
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
 * Tool definition for get_locations
 */
export const getLocationsTool = {
  name: 'get_locations',
  description: `Get companies grouped by location (Municipio/Departamento) for a search term.

Uses DuckDB cache for fast results. Returns locations with company counts, sorted by frequency.`,
  inputSchema: {
    type: 'object',
    properties: {
      companyName: {
        type: 'string',
        description: 'Company name or partial name to search (e.g., "Kaizen", "Bancolombia")',
      },
    },
    required: ['companyName'],
  },
};
