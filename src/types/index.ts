/**
 * RUES Company Information Types
 */

/**
 * Basic company information from search results
 */
export interface CompanyInfo {
  /** NIT (Número de Identificación Tributaria) - Tax ID */
  nit: string;
  /** Full legal name (Razón Social) */
  razonSocial: string;
  /** Company category/type */
  categoria: string;
  /** Abbreviation/sigla */
  sigla: string;
  /** Municipality/Department location */
  municipioDepartamento: string;
  /** Company status (ACTIVA, INACTIVA, etc.) */
  estado: string;
  /** Full company details (optional, when detailed info is cached) */
  details?: CompanyDetails;
}

/**
 * Company search results with location grouping
 */
export interface SearchResults {
  /** Search term used */
  searchQuery: string;
  /** Total companies found */
  totalResults: number;
  /** Companies grouped by location */
  locations: LocationGroup[];
  /** All companies (optionally filtered) */
  companies: CompanyInfo[];
}

/**
 * Companies grouped by location
 */
export interface LocationGroup {
  /** Location name (Municipio/Departamento) */
  location: string;
  /** Number of companies at this location */
  count: number;
}

/**
 * Detailed company information from detail tabs
 */
export interface CompanyDetails {
  /** NIT */
  nit: string;
  /** Full legal name */
  razonSocial: string;
  /** General information */
  general?: GeneralInfo;
  /** Economic activity */
  economica?: EconomicaInfo;
  /** Legal representative */
  representante?: RepresentanteInfo;
  /** Establishments */
  establecimientos?: EstablecimientoInfo[];
}

/**
 * General company information
 */
export interface GeneralInfo {
  [key: string]: string | undefined;
  numeroInscripcion?: string;
  categoria?: string;
  camaraComercio?: string;
  numeroMatricula?: string;
  estado?: string;
  direccion?: string;
  telefono?: string;
  email?: string;
}

/**
 * Economic activity information
 */
export interface EconomicaInfo {
  [key: string]: string | undefined;
  codigoCiiu?: string;
  actividadEconomica?: string;
  fechaInicio?: string;
}

/**
 * Legal representative information
 */
export interface RepresentanteInfo {
  [key: string]: string | undefined;
  nombre?: string;
  tipoDocumento?: string;
  numeroDocumento?: string;
  cargo?: string;
}

/**
 * Establishment information
 */
export interface EstablecimientoInfo {
  [key: string]: string | undefined;
  direccion?: string;
  municipio?: string;
  departamento?: string;
}

/**
 * Search parameters for company search
 */
export interface SearchParams {
  /** Company name or partial name to search */
  companyName: string;
  /** Filter only active companies */
  filterActive?: boolean;
  /** Group results by location */
  groupByLocation?: boolean;
}

/**
 * Details request parameters
 */
export interface DetailsParams {
  /** Company NIT */
  nit: string;
  /** Full company name */
  companyName?: string;
}

/**
 * RUES configuration options
 */
export interface RuesConfig {
  /** Headless mode for Selenium */
  headless?: boolean;
  /** Timeout in milliseconds */
  timeout?: number;
  /** Download directory for Excel files */
  downloadDir?: string;
  /** Chrome binary path (optional) */
  chromeBinaryPath?: string;
}
