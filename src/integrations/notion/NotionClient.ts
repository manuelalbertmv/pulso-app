import { NotionBlockType } from '../../models';
import {
  NotionOAuthSession,
  NotionPageSummary,
  ParsedNotionBlock,
  RawNotionBlock,
} from './types';
import { extractPlainText, parseNotionBlocks } from './parser';
import { NotionTokenStore } from './tokenStorage';

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_API_VERSION = '2022-06-28';

export interface NotionGateway {
  isAuthenticated(): Promise<boolean>;
  searchAuthorizedPages(): Promise<NotionPageSummary[]>;
  listRawPageBlocks(pageId: string): Promise<RawNotionBlock[]>;
  listParsedPageBlocks(pageId: string): Promise<ParsedNotionBlock[]>;
  getBlock(blockId: string, pageId: string): Promise<ParsedNotionBlock | null>;
  appendTodoBlock(
    pageId: string,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock>;
  updateBlock(
    blockId: string,
    pageId: string,
    blockType: NotionBlockType,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock>;
  exchangeOAuthCode(params: {
    code: string;
    redirectUri: string;
    proxyBaseUrl: string;
  }): Promise<NotionOAuthSession>;
  disconnect(): Promise<void>;
}

interface NotionSearchPageResponse {
  results: Array<{
    id: string;
    url: string;
    last_edited_time: string;
    icon?: { type: string; emoji?: string } | null;
    properties?: Record<
      string,
      {
        type?: string;
        title?: Array<{ plain_text?: string }>;
      }
    >;
  }>;
}

interface NotionBlocksResponse {
  results: RawNotionBlock[];
  has_more: boolean;
  next_cursor: string | null;
}

function extractPageTitle(
  properties?: NotionSearchPageResponse['results'][number]['properties']
): string {
  if (!properties) return 'Página sin título';
  for (const prop of Object.values(properties)) {
    if (prop?.type === 'title' && Array.isArray(prop.title)) {
      const text = extractPlainText(prop.title);
      if (text) return text;
    }
  }
  return 'Página sin título';
}

export class HttpNotionGateway implements NotionGateway {
  constructor(private readonly tokenStore: NotionTokenStore) {}

  async isAuthenticated(): Promise<boolean> {
    const session = await this.tokenStore.getSession();
    return Boolean(session?.accessToken);
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const session = await this.tokenStore.getSession();
    if (!session?.accessToken) {
      throw new Error('Notion no está conectado. Inicia sesión con OAuth desde Configuración.');
    }
    return {
      Authorization: `Bearer ${session.accessToken}`,
      'Notion-Version': NOTION_API_VERSION,
      'Content-Type': 'application/json',
    };
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${NOTION_API_BASE}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      throw new Error(
        `Notion API (${response.status}): ${bodyText || response.statusText}`
      );
    }

    return (await response.json()) as T;
  }

  async searchAuthorizedPages(): Promise<NotionPageSummary[]> {
    const data = await this.requestJson<NotionSearchPageResponse>('/search', {
      method: 'POST',
      body: JSON.stringify({
        filter: { value: 'page', property: 'object' },
        sort: { direction: 'descending', timestamp: 'last_edited_time' },
        page_size: 50,
      }),
    });

    return data.results.map((page) => ({
      id: page.id,
      title: extractPageTitle(page.properties),
      url: page.url,
      lastEditedTime: page.last_edited_time,
      iconEmoji: page.icon?.type === 'emoji' ? page.icon.emoji ?? null : null,
    }));
  }

  async listRawPageBlocks(pageId: string): Promise<RawNotionBlock[]> {
    const allBlocks: RawNotionBlock[] = [];
    let cursor: string | null = null;

    do {
      const query: string = cursor
        ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}`
        : '?page_size=100';
      const data: NotionBlocksResponse = await this.requestJson<NotionBlocksResponse>(
        `/blocks/${pageId}/children${query}`,
        { method: 'GET' }
      );
      allBlocks.push(...data.results);
      cursor = data.has_more ? data.next_cursor : null;
    } while (cursor);

    return allBlocks;
  }

  async listParsedPageBlocks(pageId: string): Promise<ParsedNotionBlock[]> {
    const raw = await this.listRawPageBlocks(pageId);
    return parseNotionBlocks(pageId, raw);
  }

  async getBlock(
    blockId: string,
    pageId: string
  ): Promise<ParsedNotionBlock | null> {
    const raw = await this.requestJson<RawNotionBlock>(`/blocks/${blockId}`, {
      method: 'GET',
    });
    const parsed = parseNotionBlocks(pageId, [raw]);
    return parsed[0] ?? null;
  }

  async appendTodoBlock(
    pageId: string,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock> {
    const data = await this.requestJson<{ results: RawNotionBlock[] }>(
      `/blocks/${pageId}/children`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          children: [
            {
              object: 'block',
              type: 'to_do',
              to_do: {
                rich_text: [{ type: 'text', text: { content: title } }],
                checked,
              },
            },
          ],
        }),
      }
    );

    const created = data.results[0];
    if (!created) {
      throw new Error('Notion no devolvió el bloque creado.');
    }

    return {
      notionBlockId: created.id,
      notionPageId: pageId,
      blockType: 'to_do',
      title,
      checked,
      lastEditedTime: created.last_edited_time,
    };
  }

  async updateBlock(
    blockId: string,
    pageId: string,
    blockType: NotionBlockType,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock> {
    const richText = [{ type: 'text', text: { content: title } }];
    let body: Record<string, unknown>;

    if (blockType === 'to_do') {
      body = { to_do: { rich_text: richText, checked } };
    } else if (blockType === 'bulleted_list_item') {
      body = { bulleted_list_item: { rich_text: richText } };
    } else if (blockType === 'numbered_list_item') {
      body = { numbered_list_item: { rich_text: richText } };
    } else {
      body = { paragraph: { rich_text: richText } };
    }

    const updated = await this.requestJson<RawNotionBlock>(
      `/blocks/${blockId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );

    return {
      notionBlockId: updated.id,
      notionPageId: pageId,
      blockType,
      title,
      checked: blockType === 'to_do' ? checked : false,
      lastEditedTime: updated.last_edited_time,
    };
  }

  /**
   * Intercambia el código OAuth a través del servidor intermediario Debian.
   * La app móvil jamás contiene `NOTION_CLIENT_SECRET`.
   */
  async exchangeOAuthCode(params: {
    code: string;
    redirectUri: string;
    proxyBaseUrl: string;
  }): Promise<NotionOAuthSession> {
    const cleanBase = params.proxyBaseUrl.replace(/\/+$/, '');
    const response = await fetch(`${cleanBase}/oauth/notion/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: params.code,
        redirectUri: params.redirectUri,
      }),
    });

    if (!response.ok) {
      const msg = await response.text().catch(() => '');
      throw new Error(
        `No se pudo completar el intercambio OAuth con el servidor intermediario (${response.status}): ${msg}`
      );
    }

    const data = (await response.json()) as {
      accessToken: string;
      workspaceId: string;
      workspaceName: string;
      botId: string;
    };

    const session: NotionOAuthSession = {
      accessToken: data.accessToken,
      workspaceId: data.workspaceId,
      workspaceName: data.workspaceName,
      botId: data.botId,
      connectedAt: new Date().toISOString(),
    };

    await this.tokenStore.saveSession(session);
    return session;
  }

  async disconnect(): Promise<void> {
    await this.tokenStore.clearSession();
  }
}

export function buildNotionAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    response_type: 'code',
    owner: 'user',
    redirect_uri: params.redirectUri,
    state: params.state,
  });
  return `https://api.notion.com/v1/oauth/authorize?${query.toString()}`;
}
