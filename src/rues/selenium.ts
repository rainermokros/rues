/**
 * RUES Selenium-based scraper
 * Ports the Python rues_unified.py functionality to TypeScript
 */

import { Builder, By, until, WebDriver, WebElement } from 'selenium-webdriver';
import { Options as ChromeOptions } from 'selenium-webdriver/chrome.js';
import { writeFileSync, unlinkSync, existsSync, readdirSync, readFileSync, statSync, mkdirSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import { exec } from 'child_process';
import { CompanyInfo, CompanyDetails, RuesConfig, LocationGroup, GeneralInfo } from '../types/index.js';

const execAsync = promisify(exec);

/**
 * RUES base URL
 */
const RUES_BASE_URL = 'https://rues.org.co/buscar/RM';

/**
 * Default configuration
 */
const DEFAULT_CONFIG: Required<RuesConfig> = {
  headless: true,
  timeout: 20000,
  downloadDir: '/tmp/rues-downloads',
  chromeBinaryPath: '',
};

/**
 * RUES Scraper Class
 */
export class RuesScraper {
  private driver: WebDriver | null = null;
  private config: Required<RuesConfig>;

  constructor(config: RuesConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize Selenium WebDriver with Chrome
   */
  private async initDriver(): Promise<WebDriver> {
    if (this.driver) {
      return this.driver;
    }

    const chromeOptions = new ChromeOptions();

    if (this.config.headless) {
      chromeOptions.addArguments('--headless=new');
    }
    chromeOptions.addArguments('--no-sandbox');
    chromeOptions.addArguments('--disable-dev-shm-usage');
    chromeOptions.addArguments('--disable-gpu');
    chromeOptions.addArguments('--window-size=1920,1080');
    chromeOptions.addArguments('--disable-blink-features=AutomationControlled');
    chromeOptions.addArguments('--disable-infobars');
    chromeOptions.addArguments('--exclude-switches=enable-automation');

    if (this.config.chromeBinaryPath) {
      chromeOptions.setChromeBinaryPath(this.config.chromeBinaryPath);
    }

    // Setup download preferences
    chromeOptions.setUserPreferences({
      'download.default_directory': this.config.downloadDir,
      'download.prompt_for_download': false,
      'download.directory_upgrade': true,
      'safebrowsing.enabled': true,
      'safebrowsing.disable_download_protection': false,
      'plugins.always_open_pdf_externally': true,
      'profile.default_content_settings.popups': 0,
    });

    this.driver = await new Builder()
      .forBrowser('chrome')
      .setChromeOptions(chromeOptions)
      .build();

    await this.driver.manage().setTimeouts({ implicit: this.config.timeout });

    return this.driver;
  }

  /**
   * Build search URL for a company name
   */
  private buildSearchUrl(companyName: string): string {
    const encoded = encodeURIComponent(companyName.toUpperCase());
    return `${RUES_BASE_URL}/${encoded}`;
  }

  /**
   * Clean up any existing Excel files in download directory
   */
  private cleanupDownloads(): void {
    if (!existsSync(this.config.downloadDir)) {
      return;
    }
    const files = readdirSync(this.config.downloadDir);
    for (const file of files) {
      if (file.endsWith('.xlsx') || file.endsWith('.xls')) {
        unlinkSync(join(this.config.downloadDir, file));
      }
    }
  }

  /**
   * Wait for Excel file to appear in download directory
   */
  private async waitForDownload(timeoutMs: number = 45000): Promise<string | null> {
    const startTime = Date.now();
    let lastSize = 0;
    let stableCount = 0;
    let iteration = 0;

    console.error(`Waiting for download in: ${this.config.downloadDir}`);

    while (Date.now() - startTime < timeoutMs) {
      iteration++;

      if (!existsSync(this.config.downloadDir)) {
        console.error(`[Download] Directory doesn't exist yet...`);
        await this.sleep(500);
        continue;
      }

      const files = readdirSync(this.config.downloadDir)
        .filter(f => f.endsWith('.xlsx') || f.endsWith('.xls') || f.endsWith('.crdownload'));

      if (iteration % 10 === 0) {
        console.error(`[Download] Checking... (${files.length} files found)`);
      }

      if (files.length > 0) {
        // Get the most recently modified file
        let newestFile = files[0];
        let newestTime = 0;

        for (const f of files) {
          try {
            const fullPath = join(this.config.downloadDir, f);
            const stats = require('fs').statSync(fullPath);
            if (stats.mtimeMs > newestTime) {
              newestTime = stats.mtimeMs;
              newestFile = f;
            }
          } catch {}
        }

        const filePath = join(this.config.downloadDir, newestFile);

        try {
          const stats = statSync(filePath);
          const sizeKB = Math.round(stats.size / 1024);

          // Check if download is complete (either .xlsx file or stable .crdownload)
          if (!newestFile.endsWith('.crdownload') && stats.size > 1000) {
            console.error(`[Download] Complete: ${newestFile} (${sizeKB} KB)`);
            return filePath;
          }

          // For .crdownload files, check if size is stable (download complete)
          if (newestFile.endsWith('.crdownload')) {
            if (stats.size === lastSize && stats.size > 10000) {
              stableCount++;
              console.error(`[Download] Stable (${stableCount}/3): ${newestFile} (${sizeKB} KB)`);
              if (stableCount >= 3) {
                // Wait for file to be renamed to .xlsx
                await this.sleep(1000);
                const finalFiles = readdirSync(this.config.downloadDir)
                  .filter(f => f.endsWith('.xlsx') || f.endsWith('.xls'));
                if (finalFiles.length > 0) {
                  const finalPath = join(this.config.downloadDir, finalFiles[0]);
                  console.error(`[Download] Complete: ${finalFiles[0]}`);
                  return finalPath;
                }
              }
            } else {
              lastSize = stats.size;
              stableCount = 0;
              if (iteration % 5 === 0) {
                console.error(`[Download] Progress: ${newestFile} (${sizeKB} KB)...`);
              }
            }
          }
        } catch (e) {
          console.error(`[Download] Error checking file: ${e}`);
        }
      }

      await this.sleep(500);
    }

    console.error(`[Download] Timeout after ${timeoutMs}ms`);
    return null;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Search for companies by name and return parsed results
   */
  async searchCompanies(companyName: string, filterActive: boolean = true): Promise<CompanyInfo[]> {
    const driver = await this.initDriver();
    this.cleanupDownloads();

    const searchUrl = this.buildSearchUrl(companyName);
    console.error(`Navigating to: ${searchUrl}`);

    await driver.get(searchUrl);
    await this.sleep(3000); // Wait for page load

    // Click search button
    try {
      const searchBtn = await driver.wait(
        until.elementLocated(By.css('button.btn-busqueda, button.busqueda__button--xs')),
        10000
      );
      await searchBtn.click();
      console.error('Search button clicked');
    } catch (e) {
      // Maybe search already happened
      console.error('Search button not found, continuing...');
    }

    await this.sleep(3000); // Wait for results

    // Click Excel download button
    console.error('Looking for Excel download button...');
    const excelBtn = await driver.wait(
      until.elementLocated(By.id('btn-excel')),
      10000
    );
    await excelBtn.click();
    console.error('Excel download clicked');

    // Wait for download
    const excelPath = await this.waitForDownload();

    if (!excelPath) {
      throw new Error('Excel download timed out');
    }

    console.error(`Excel downloaded: ${excelPath}`);

    // Parse Excel file
    const companies = await this.parseExcelFile(excelPath, filterActive);

    // Cleanup
    try {
      unlinkSync(excelPath);
      this.cleanupTempScript();
    } catch {}

    return companies;
  }

  /**
   * Parse Excel file using Node.js
   */
  private async parseExcelFile(filePath: string, filterActive: boolean): Promise<CompanyInfo[]> {
    // Use python to parse Excel since Node.js Excel libraries can be tricky
    // Write script to temp file to avoid shell escaping issues with spaces in filename
    const filterActiveStr = filterActive ? 'True' : 'False';
    const pythonScript = `
import pandas as pd
import sys
import json

try:
    df = pd.read_excel('${filePath.replace(/\\/g, '\\\\')}')

    # Standardize column names
    df.columns = df.columns.str.strip()

    # Filter by status if requested
    if ${filterActiveStr} and 'Estado' in df.columns:
        df = df[df['Estado'] == 'ACTIVA']

    # Convert to list of dicts, filtering out invalid NITs
    result = []
    for _, row in df.iterrows():
        nit = row.get('NIT', None)
        # Skip rows with NaN or invalid NITs (including 0, 0.0, nan, empty)
        if pd.isna(nit) or str(nit).lower() == 'nan' or str(nit).strip() == '' or str(nit) in ['0', '0.0']:
            continue
        # Convert NIT to integer to remove decimal, then to string (e.g., 902003329.0 -> 902003329 -> "902003329")
        try:
            nit_int = int(float(nit))
            nit_str = str(nit_int)
        except:
            continue
        result.append({
            'nit': nit_str,
            'razonSocial': str(row.get('Razon Social', row.get('Razón Social', ''))),
            'categoria': str(row.get('Categoria', '')),
            'sigla': str(row.get('Sigla', '')),
            'municipioDepartamento': str(row.get('Municipio/Departamento', '')),
            'estado': str(row.get('Estado', ''))
        })

    print(json.dumps(result, ensure_ascii=False))
except Exception as e:
    print(f"ERROR: {str(e)}", file=sys.stderr)
    sys.exit(1)
`;

    try {
      // Write Python script to temp file
      const scriptPath = join(this.config.downloadDir, 'parse_excel.py');
      writeFileSync(scriptPath, pythonScript);

      const { stdout, stderr } = await execAsync(`python3 "${scriptPath}"`);
      if (stderr && stderr.toString().includes('ERROR:')) {
        throw new Error(stderr.toString());
      }
      return JSON.parse(stdout.toString());
    } catch (error: any) {
      console.error('Error parsing Excel:', error.message);
      throw new Error(`Failed to parse Excel: ${error.message}`);
    }
  }

  /**
   * Cleanup temp Python script file
   */
  private cleanupTempScript(): void {
    const scriptPath = join(this.config.downloadDir, 'parse_excel.py');
    try {
      unlinkSync(scriptPath);
    } catch {}
  }

  /**
   * Group companies by location
   */
  groupByLocation(companies: CompanyInfo[]): LocationGroup[] {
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
   * Get companies by location
   */
  getCompaniesByLocation(companies: CompanyInfo[], location: string): CompanyInfo[] {
    return companies
      .filter(c => c.municipioDepartamento === location)
      .sort((a, b) => a.razonSocial.localeCompare(b.razonSocial));
  }

  /**
   * Scrape detailed company information
   */
  async getCompanyDetails(companyName: string): Promise<CompanyDetails> {
    const driver = await this.initDriver();

    const searchUrl = this.buildSearchUrl(companyName);
    console.error(`Fetching details for: ${companyName}`);

    await driver.get(searchUrl);
    await this.sleep(3000);

    // Click "Ver información" link
    try {
      const viewInfoLink = await driver.wait(
        until.elementLocated(By.partialLinkText('Ver información')),
        10000
      );
      await viewInfoLink.click();
      console.error('Clicked "Ver información"');
    } catch (e) {
      throw new Error('Could not find "Ver información" link');
    }

    // Wait for detail page to load
    await driver.wait(
      until.elementLocated(By.css('#detail-tabs-tab-pestana_general')),
      10000
    );

    await this.sleep(2000);

    // Extract data from all tabs
    const details: CompanyDetails = {
      nit: '',
      razonSocial: companyName,
    };

    // Tabs to process
    const tabs = [
      { name: 'General', selector: '#detail-tabs-tab-pestana_general', pane: 'detail-tabs-tabpane-pestana_general' },
      { name: 'Economica', selector: '#detail-tabs-tab-pestana_economica', pane: 'detail-tabs-tabpane-pestana_economica' },
      { name: 'Representante', selector: '#detail-tabs-tab-pestana_representante', pane: 'detail-tabs-tabpane-pestana_representante' },
      { name: 'Establecimientos', selector: '#detail-tabs-tab-pestana_establecimientos', pane: 'detail-tabs-tabpane-pestana_establecimientos' },
    ];

    for (const tab of tabs) {
      try {
        // Click tab
        const tabElement = await driver.wait(until.elementLocated(By.css(tab.selector)), 5000);
        await tabElement.click();
        await this.sleep(1500);

        // Get tab content
        const pane = await driver.findElement(By.css(`#${tab.pane}`));
        const html = await pane.getAttribute('innerHTML');

        // Parse structured data from registroapi divs
        const tabData = this.parseTabContent(html);

        // Store in appropriate section
        if (tab.name === 'General') {
          details.general = tabData as GeneralInfo;
        } else if (tab.name === 'Economica') {
          details.economica = tabData;
        } else if (tab.name === 'Representante') {
          details.representante = tabData;
        }
      } catch (e) {
        console.error(`Error processing tab ${tab.name}:`, e);
      }
    }

    return details;
  }

  /**
   * Parse tab content HTML
   */
  private parseTabContent(html: string): Record<string, string> {
    const result: Record<string, string> = {};

    // Look for registroapi structure (label + value pairs)
    const labelMatches = html.matchAll(/class="[^"]*registroapi__etiqueta[^"]*"[^>]*>([^<]+)</g);
    const valueMatches = html.matchAll(/class="[^"]*registroapi__valor[^"]*"[^>]*>([^<]+)</g);

    const labels = Array.from(labelMatches).map(m => m[1].trim());
    const values = Array.from(valueMatches).map(m => m[1].trim());

    for (let i = 0; i < Math.min(labels.length, values.length); i++) {
      const key = labels[i].replace(/:/g, '').trim();
      const value = values[i].trim();
      if (key && value) {
        result[this.camelCase(key)] = value;
      }
    }

    return result;
  }

  /**
   * Convert string to camelCase
   */
  private camelCase(str: string): string {
    return str
      .toLowerCase()
      .replace(/[^a-z0-9]+(.)/g, (_, chr) => chr.toUpperCase());
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    if (this.driver) {
      await this.driver.quit();
      this.driver = null;
    }
  }
}

/**
 * Create a new RUES scraper instance
 */
export function createScraper(config?: RuesConfig): RuesScraper {
  return new RuesScraper(config);
}
