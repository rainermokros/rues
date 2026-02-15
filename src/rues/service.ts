/**
 * RUES Service Layer
 * Hybrid approach: DuckDB cache + RUES refresh
 */

import { createScraper, RuesScraper } from './selenium.js';
import { createCache, RuesCache } from './cache.js';
import { CompanyInfo, CompanyDetails } from '../types/index.js';

/**
 * RUES Service with caching
 */
export class RuesService {
  private cache: RuesCache;
  private scraper: RuesScraper;

  constructor() {
    this.cache = createCache();
    this.scraper = createScraper({
      headless: true,
      timeout: 30000,
    });
  }

  /**
   * Search companies with hybrid cache strategy
   *
   * Flow:
   * 1. Check DuckDB cache for matching companies
   * 2. If cache hit → query RUES for refresh/update
   * 3. If cache miss → full RUES scrape
   * 4. Update DuckDB with fresh data
   */
  async searchCompanies(searchTerm: string, filterActive: boolean = true): Promise<CompanyInfo[]> {
    console.error(`[RuesService] Searching: "${searchTerm}"`);

    // Step 1: Check cache first
    console.error(`[RuesService] Step 1: Checking DuckDB cache...`);
    let cachedCompanies = await this.cache.searchByCompanyName(searchTerm);
    console.error(`[RuesService]   Cache found: ${cachedCompanies.length} companies`);

    // Step 2: If cache has results, refresh from RUES
    if (cachedCompanies.length > 0) {
      console.error(`[RuesService] Step 2: Cache hit - refreshing from RUES...`);

      // Get fresh data from RUES
      const freshCompanies = await this.scraper.searchCompanies(searchTerm, filterActive);
      console.error(`[RuesService]   RUES returned: ${freshCompanies.length} companies`);

      // Update cache with fresh data
      for (const company of freshCompanies) {
        await this.cache.upsertCompany(company);
      }

      return freshCompanies;
    }

    // Step 3: Cache miss - full RUES scrape
    console.error(`[RuesService] Step 3: Cache miss - full RUES scrape...`);
    const companies = await this.scraper.searchCompanies(searchTerm, filterActive);
    console.error(`[RuesService]   RUES returned: ${companies.length} companies`);

    // Step 4: Populate cache
    if (companies.length > 0) {
      console.error(`[RuesService] Step 4: Populating cache...`);
      await this.cache.upsertBatch(companies);
      const stats = await this.cache.getStats();
      console.error(`[RuesService]   Cache stats: ${stats.totalCompanies} total, ${stats.activeCompanies} active`);
    }

    return companies;
  }

  /**
   * Get company details with caching
   */
  async getCompanyDetails(nit: string, companyName?: string): Promise<CompanyDetails> {
    console.error(`[RuesService] Getting details for NIT: ${nit}`);

    // Check if we need to refresh
    const needsRefresh = await this.cache.needsRefresh(nit);
    const cached = await this.cache.getByNIT(nit);

    if (cached && !needsRefresh && cached.details) {
      console.error(`[RuesService]   Returning cached details`);
      return cached.details as CompanyDetails;
    }

    // Fetch from RUES
    console.error(`[RuesService]   Fetching from RUES...`);
    const searchTerm = companyName || nit;
    const details = await this.scraper.getCompanyDetails(searchTerm);

    // Update cache
    const companyInfo = await this.cache.getByNIT(nit);
    if (companyInfo) {
      await this.cache.upsertCompany({
        ...companyInfo,
        details,
      });
    }

    return details;
  }

  /**
   * Get companies by location (uses cached data)
   */
  async getCompaniesByLocation(searchTerm: string, location: string): Promise<CompanyInfo[]> {
    // First ensure we have fresh data for this search
    const companies = await this.searchCompanies(searchTerm, true);

    // Filter by location
    return companies.filter(c => c.municipioDepartamento === location);
  }

  /**
   * Group companies by location (uses cached data)
   */
  async groupByLocation(searchTerm: string): Promise<Array<{ location: string; count: number }>> {
    const companies = await this.searchCompanies(searchTerm, true);

    const locationMap = new Map<string, number>();
    for (const company of companies) {
      const loc = company.municipioDepartamento || 'Unknown';
      locationMap.set(loc, (locationMap.get(loc) || 0) + 1);
    }

    return Array.from(locationMap.entries())
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    return this.cache.getStats();
  }

  /**
   * Clear cache (useful for testing/reset)
   */
  async clearCache() {
    return this.cache.clearCache();
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    await this.scraper.cleanup();
    this.cache.close();
  }
}

/**
 * Create a new RUES service instance
 */
export function createService(): RuesService {
  return new RuesService();
}
