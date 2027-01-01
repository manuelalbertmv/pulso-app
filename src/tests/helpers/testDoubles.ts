import {
  NotificationDriver,
  ScheduleLocalNotificationInput,
} from '../../notifications';
import {
  NotionGateway,
  NotionOAuthSession,
  NotionPageSummary,
  ParsedNotionBlock,
  RawNotionBlock,
  parseNotionBlocks,
} from '../../integrations/notion';
import { NotionBlockType } from '../../models';
import { NetworkStatusProvider } from '../../sync';

export interface RecordedNotification extends ScheduleLocalNotificationInput {
  id: string;
}

export class InMemoryNotificationDriver implements NotificationDriver {
  scheduled = new Map<string, RecordedNotification>();
  cancelledIds: string[] = [];
  categoriesConfigured = false;
  private counter = 0;

  async requestPermissions(): Promise<boolean> {
    return true;
  }

  async configureCategories(): Promise<void> {
    this.categoriesConfigured = true;
  }

  async schedule(input: ScheduleLocalNotificationInput): Promise<string> {
    this.counter += 1;
    const id = `notif_${this.counter}`;
    this.scheduled.set(id, { ...input, id });
    return id;
  }

  async cancel(notificationId: string): Promise<void> {
    this.scheduled.delete(notificationId);
    this.cancelledIds.push(notificationId);
  }

  async cancelAll(): Promise<void> {
    this.scheduled.clear();
  }

  async getAllScheduledIds(): Promise<string[]> {
    return Array.from(this.scheduled.keys());
  }
}

export class ControllableNetworkProvider implements NetworkStatusProvider {
  online = true;
  async isOnline(): Promise<boolean> {
    return this.online;
  }
}

export class InMemoryNotionGateway implements NotionGateway {
  authenticated = true;
  pages: NotionPageSummary[] = [];
  blocksByPage = new Map<string, RawNotionBlock[]>();
  shouldFailNextWrite = false;
  private blockCounter = 100;

  async isAuthenticated(): Promise<boolean> {
    return this.authenticated;
  }

  async searchAuthorizedPages(): Promise<NotionPageSummary[]> {
    return [...this.pages];
  }

  async listRawPageBlocks(pageId: string): Promise<RawNotionBlock[]> {
    return [...(this.blocksByPage.get(pageId) ?? [])];
  }

  async listParsedPageBlocks(pageId: string): Promise<ParsedNotionBlock[]> {
    const raw = await this.listRawPageBlocks(pageId);
    return parseNotionBlocks(pageId, raw);
  }

  async getBlock(
    blockId: string,
    pageId: string
  ): Promise<ParsedNotionBlock | null> {
    const parsed = await this.listParsedPageBlocks(pageId);
    return parsed.find((b) => b.notionBlockId === blockId) ?? null;
  }

  async appendTodoBlock(
    pageId: string,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock> {
    if (this.shouldFailNextWrite) {
      this.shouldFailNextWrite = false;
      throw new Error('Simulated Notion 503 outage');
    }
    this.blockCounter += 1;
    const id = `notion_blk_${this.blockCounter}`;
    const lastEditedTime = new Date().toISOString();
    const raw: RawNotionBlock = {
      id,
      type: 'to_do',
      last_edited_time: lastEditedTime,
      to_do: {
        rich_text: [{ plain_text: title }],
        checked,
      },
    };
    const list = this.blocksByPage.get(pageId) ?? [];
    list.push(raw);
    this.blocksByPage.set(pageId, list);

    return {
      notionBlockId: id,
      notionPageId: pageId,
      blockType: 'to_do',
      title,
      checked,
      lastEditedTime,
    };
  }

  async updateBlock(
    blockId: string,
    pageId: string,
    blockType: NotionBlockType,
    title: string,
    checked: boolean
  ): Promise<ParsedNotionBlock> {
    if (this.shouldFailNextWrite) {
      this.shouldFailNextWrite = false;
      throw new Error('Simulated Notion 503 outage');
    }
    const list = this.blocksByPage.get(pageId) ?? [];
    const target = list.find((b) => b.id === blockId);
    const lastEditedTime = new Date(Date.now() + 1000).toISOString();

    if (target) {
      target.last_edited_time = lastEditedTime;
      if (target.type === 'to_do' && target.to_do) {
        target.to_do.rich_text = [{ plain_text: title }];
        target.to_do.checked = checked;
      } else if (target.type === 'bulleted_list_item' && target.bulleted_list_item) {
        target.bulleted_list_item.rich_text = [{ plain_text: title }];
      } else if (target.type === 'numbered_list_item' && target.numbered_list_item) {
        target.numbered_list_item.rich_text = [{ plain_text: title }];
      } else if (target.type === 'paragraph' && target.paragraph) {
        target.paragraph.rich_text = [{ plain_text: title }];
      }
    }

    return {
      notionBlockId: blockId,
      notionPageId: pageId,
      blockType,
      title,
      checked,
      lastEditedTime,
    };
  }

  async exchangeOAuthCode(): Promise<NotionOAuthSession> {
    this.authenticated = true;
    return {
      accessToken: 'test_token',
      workspaceId: 'ws_1',
      workspaceName: 'Workspace Personal',
      botId: 'bot_1',
      connectedAt: new Date().toISOString(),
    };
  }

  async disconnect(): Promise<void> {
    this.authenticated = false;
  }
}
