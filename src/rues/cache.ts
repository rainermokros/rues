/**
 * DuckDB Cache Layer for RUES data
 * Provides fast local storage with RUES refresh strategy
 */

import Database from 'duckdb';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { CompanyInfo, CompanyDetails } from '../types/index.js';

/**
 * Cache database configuration
 */
const CACHE_DIR = process.env.RUES_CACHE_DIR || '/tmp/rues-cache';
const CACHE_DB = join(CACHE_DIR, 'rues.db');
const CACHE_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 year

/**
 * Ensure cache directory exists
 */
function ensureCacheDir() {
  if (!existsSync(CACHE_DIR)) {
    mkdirSync(CACHE_DIR, { recursive: true });
  }
}

/**
 * DuckDB Cache class
 */
export class RuesCache {
  private db: any;

  constructor() {
    ensureCacheDir();
    this.db = new Database.Database(CACHE_DB);
    this.initializeSchema();
  }

  /**
   * Initialize database schema
   */
  private initializeSchema(): void {
    // Create table without full-text index (not needed for basic search)
    const createTable = `
      CREATE TABLE IF NOT EXISTS companies (
        nit VARCHAR PRIMARY KEY,
        razon_social VARCHAR NOT NULL,
        categoria VARCHAR,
        sigla VARCHAR,
        municipio_departamento VARCHAR,
        estado VARCHAR,
        search_terms VARCHAR,  -- JSON string array
        cached_at TIMESTAMP,
        ttl TIMESTAMP,
        details JSON
      );
    `;

    // Create regular indexes
    const createIndex = `
      CREATE INDEX IF NOT EXISTS idx_razon_social ON companies(razon_social);
      CREATE INDEX IF NOT EXISTS idx_estado ON companies(estado);
    `;

    this.db.run(createTable, (err: any) => {
      if (err) console.error('Error creating table:', err);
    });

    this.db.run(createIndex, (err: any) => {
      if (err) console.error('Error creating index:', err);
    });
  }

  /**
   * Search cache by company name (exact or fuzzy match)
   */
  async searchByCompanyName(searchTerm: string): Promise<CompanyInfo[]> {
    const escape = (s: string) => s.replace(/'/g, "''");

    // Try exact match first
    const exactSql = `
      SELECT nit, razon_social as razonSocial, categoria, sigla,
             municipio_departamento as municipioDepartamento, estado
      FROM companies
      WHERE LOWER(razon_social) = LOWER('${escape(searchTerm)}')
      LIMIT 10
    `;

    // Try partial match
    const partialSql = `
      SELECT nit, razon_social as razonSocial, categoria, sigla,
             municipio_departamento as municipioDepartamento, estado
      FROM companies
      WHERE LOWER(razon_social) LIKE LOWER('%' || '${escape(searchTerm)}' || '%')
      ORDER BY
        CASE
          WHEN LOWER(razon_social) LIKE LOWER('${escape(searchTerm)}' || '%') THEN 1
          ELSE 2
        END,
        razon_social
      LIMIT 50
    `;

    return new Promise((resolve, reject) => {
      this.db.all(exactSql, (err: any, rows: any[]) => {
        if (err) {
          reject(err);
        } else if (rows && rows.length > 0) {
          resolve(rows);
        } else {
          // Try partial match
          this.db.all(partialSql, (err2: any, rows2: any[]) => {
            if (err2) {
              reject(err2);
            } else {
              resolve(rows2 || []);
            }
          });
        }
      });
    });
  }

  /**
   * Get company by NIT
   */
  async getByNIT(nit: string): Promise<CompanyInfo | null> {
    const sql = `
      SELECT nit, razon_social as razonSocial, categoria, sigla,
             municipio_departamento as municipioDepartamento, estado,
             details
      FROM companies
      WHERE nit = '${nit.replace(/'/g, "''")}'
    `;

    return new Promise((resolve, reject) => {
      this.db.all(sql, (err: any, rows: any[]) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows && rows.length > 0 ? rows[0] : null);
        }
      });
    });
  }

  /**
   * Check if cache entry needs refresh
   */
  async needsRefresh(nit: string): Promise<boolean> {
    const sql = `
      SELECT ttl < CURRENT_TIMESTAMP as needs_refresh
      FROM companies
      WHERE nit = '${nit.replace(/'/g, "''")}'
    `;

    return new Promise((resolve, reject) => {
      this.db.all(sql, (err: any, rows: any[]) => {
        if (err) {
          reject(err);
        } else {
          const row = rows && rows.length > 0 ? rows[0] : null;
          resolve(!row || row.needs_refresh === true);
        }
      });
    });
  }

  /**
   * Upsert company to cache
   */
  async upsertCompany(company: CompanyInfo & { details?: CompanyDetails }): Promise<void> {
    const searchTerms = this.extractSearchTerms(company.razonSocial);
    const searchTermsJson = JSON.stringify(searchTerms);
    const now = new Date().toISOString();
    const ttl = new Date(Date.now() + CACHE_TTL_MS).toISOString();

    // Prepare all values, ensure no undefined
    const detailsJson = company.details ? JSON.stringify(company.details) : null;
    const detailsValue = detailsJson ? `'${detailsJson.replace(/'/g, "''")}'` : 'NULL';

    // Escape strings for SQL (basic escaping)
    const escape = (s: string) => s.replace(/'/g, "''");

    // Debug logging
    console.error(`[Cache] Upserting: ${company.nit} - ${company.razonSocial}`);

    // Use direct SQL to avoid prepared statement issues
    const sql = `
      INSERT OR REPLACE INTO companies (nit, razon_social, categoria, sigla, municipio_departamento, estado, search_terms, cached_at, ttl, details)
      VALUES (
        '${escape(company.nit || '')}',
        '${escape(company.razonSocial || '')}',
        '${escape(company.categoria || '')}',
        '${escape(company.sigla || '')}',
        '${escape(company.municipioDepartamento || '')}',
        '${escape(company.estado || '')}',
        '${escape(searchTermsJson)}',
        '${now}',
        '${ttl}',
        ${detailsValue}
      )
    `;

    return new Promise((resolve, reject) => {
      this.db.exec(sql, (err: any) => {
        if (err) {
          console.error(`[Cache] Insert error: ${err.message}`);
          console.error(`[Cache] SQL: ${sql.substring(0, 200)}...`);
          reject(err);
        } else {
          console.error(`[Cache] Inserted: ${company.nit}`);
          resolve();
        }
      });
    });
  }

  /**
   * Batch upsert companies
   */
  async upsertBatch(companies: CompanyInfo[]): Promise<void> {
    for (const company of companies) {
      await this.upsertCompany(company);
    }
  }

  /**
   * Extract search terms from company name
   */
  private extractSearchTerms(razonSocial: string): string[] {
    const terms: string[] = [];

    // Add full name
    terms.push(razonSocial);

    // Add words (split by spaces and common separators)
    const words = razonSocial
      .toUpperCase()
      .split(/[\s,\.]+/)
      .filter(w => w.length > 2);

    terms.push(...words);

    // Remove duplicates
    return [...new Set(terms)];
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{ totalCompanies: number; activeCompanies: number; needsRefresh: number }> {
    const sql = `
      SELECT
        COUNT(*) as total_companies,
        SUM(CASE WHEN estado = 'ACTIVA' THEN 1 ELSE 0 END) as active_companies,
        SUM(CASE WHEN ttl < CURRENT_TIMESTAMP THEN 1 ELSE 0 END) as needs_refresh
      FROM companies
    `;

    return new Promise((resolve, reject) => {
      this.db.all(sql, (err: any, rows: any[]) => {
        if (err) {
          reject(err);
        } else {
          const row = rows && rows.length > 0 ? rows[0] : null;
          resolve({
            totalCompanies: row?.total_companies || 0,
            activeCompanies: row?.active_companies || 0,
            needsRefresh: row?.needs_refresh || 0,
          });
        }
      });
    });
  }

  /**
   * Clear cache (useful for testing)
   */
  async clearCache(): Promise<void> {
    const sql = 'DELETE FROM companies';
    return new Promise((resolve, reject) => {
      this.db.exec(sql, (err: any) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Close database connection
   */
  close(): void {
    if (this.db) {
      this.db.close();
    }
  }
}

/**
 * Create a new cache instance
 */
export function createCache(): RuesCache {
  return new RuesCache();
}
