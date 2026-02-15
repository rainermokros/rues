/**
 * MCP Tool: Get Company Details (with DuckDB caching)
 */

import { DetailsParams } from '../types/index.js';
import { createService } from '../rues/service.js';

/**
 * Get company details tool handler with caching
 */
export async function getCompanyDetailsHandler(params: DetailsParams): Promise<string> {
  const service = createService();

  try {
    console.error(`[RUES] Getting company details for: ${params.companyName || params.nit}`);

    const details = await service.getCompanyDetails(params.nit, params.companyName);

    return JSON.stringify({
      success: true,
      nit: params.nit,
      details: details,
    }, null, 2);
  } catch (error: any) {
    console.error('[RUES] Error:', error.message);
    return JSON.stringify({
      success: false,
      error: error.message,
      nit: params.nit,
    }, null, 2);
  } finally {
    await service.cleanup();
  }
}

/**
 * Tool definition for get_company_details
 */
export const getCompanyDetailsTool = {
  name: 'get_company_details',
  description: `Get detailed information for a specific company from RUES.

Scrapes ALL available tabs:
- General: registration, chamber of commerce, status, address
- Económica: CIIU code, activity description, start date
- Representante: legal rep name, document, position
- Establecimientos: all establishment addresses

Data is cached in DuckDB for 1 year.`,
  inputSchema: {
    type: 'object',
    properties: {
      nit: {
        type: 'string',
        description: 'Company NIT (Tax ID number) - Recommended for accuracy',
      },
      companyName: {
        type: 'string',
        description: 'Full company legal name (Razón Social)',
      },
    },
    required: [],
  },
};

/**
 * Get companies by location tool handler with caching
 */
export async function getCompaniesByLocationHandler(params: {
  companyName: string;
  location: string;
}): Promise<string> {
  const service = createService();

  try {
    console.error(`[RUES] Getting companies at location: ${params.location} for: ${params.companyName}`);

    const companies = await service.getCompaniesByLocation(params.companyName, params.location);

    return JSON.stringify({
      success: true,
      location: params.location,
      totalCompanies: companies.length,
      companies: companies,
    }, null, 2);
  } catch (error: any) {
    console.error('[RUES] Error:', error.message);
    return JSON.stringify({
      success: false,
      error: error.message,
      location: params.location,
    }, null, 2);
  } finally {
    await service.cleanup();
  }
}

export const getCompaniesByLocationTool = {
  name: 'get_companies_by_location',
  description: `Get companies at a specific location for a search term.

Uses cached data from DuckDB. Returns companies sorted alphabetically.`,
  inputSchema: {
    type: 'object',
    properties: {
      companyName: {
        type: 'string',
        description: 'Company name or partial name to search',
      },
      location: {
        type: 'string',
        description: 'Full location name (e.g., "BOGOTA, D.C. / BOGOTA")',
      },
    },
    required: ['companyName', 'location'],
  },
};
