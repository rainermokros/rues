#!/usr/bin/env node
/**
 * MCP-RUES Server
 * Model Context Protocol server for Colombian Business Registry (RUES)
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import {
  searchCompaniesTool,
  searchCompaniesHandler,
} from './tools/search.js';
import {
  getLocationsTool,
  getLocationsHandler,
} from './tools/details.js';
import {
  getCompanyDetailsTool,
  getCompanyDetailsHandler,
  getCompaniesByLocationTool,
  getCompaniesByLocationHandler,
} from './tools/company-details.js';

/**
 * Create and configure the MCP server
 */
function createServer(): Server {
  const server = new Server(
    {
      name: 'mcp-rues',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  /**
   * Handle tool listing
   */
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        searchCompaniesTool,
        getLocationsTool,
        getCompanyDetailsTool,
        getCompaniesByLocationTool,
      ],
    };
  });

  /**
   * Handle tool execution
   */
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      let result: string;

      switch (name) {
        case 'search_companies':
          result = await searchCompaniesHandler(args as any);
          break;

        case 'get_locations':
          result = await getLocationsHandler(args as any);
          break;

        case 'get_company_details':
          result = await getCompanyDetailsHandler(args as any);
          break;

        case 'get_companies_by_location':
          result = await getCompaniesByLocationHandler(args as any);
          break;

        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [
          {
            type: 'text',
            text: result,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                success: false,
                error: error.message || 'Unknown error occurred',
                tool: name,
              },
              null,
              2
            ),
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

/**
 * Main entry point
 */
async function main() {
  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);

  console.error('MCP-RUES server running on stdio');
}

// Run the server
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
