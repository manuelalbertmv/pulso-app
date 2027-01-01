import { NotionBlockType } from '../../models';

export interface NotionRichText {
  type?: string;
  plain_text?: string;
  text?: {
    content: string;
  };
}

export interface NotionPageSummary {
  id: string;
  title: string;
  url: string;
  lastEditedTime: string;
  iconEmoji?: string | null;
}

export interface RawNotionBlock {
  id: string;
  type: string;
  archived?: boolean;
  in_trash?: boolean;
  last_edited_time: string;
  parent?: {
    type: string;
    page_id?: string;
    block_id?: string;
  };
  to_do?: {
    rich_text: NotionRichText[];
    checked: boolean;
  };
  bulleted_list_item?: {
    rich_text: NotionRichText[];
  };
  numbered_list_item?: {
    rich_text: NotionRichText[];
  };
  paragraph?: {
    rich_text: NotionRichText[];
  };
}

export interface ParsedNotionBlock {
  notionBlockId: string;
  notionPageId: string;
  blockType: NotionBlockType;
  title: string;
  checked: boolean;
  lastEditedTime: string;
}

export interface NotionOAuthSession {
  accessToken: string;
  workspaceId: string;
  workspaceName: string;
  botId: string;
  connectedAt: string;
}
