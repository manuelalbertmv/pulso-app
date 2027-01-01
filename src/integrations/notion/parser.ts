import {
  Activity,
  ActivityStatus,
  Category,
  NotionBlockType,
  NotionImportPreviewItem,
} from '../../models';
import { NotionRichText, ParsedNotionBlock, RawNotionBlock } from './types';

const SUPPORTED_BLOCK_TYPES = new Set<NotionBlockType>([
  'to_do',
  'bulleted_list_item',
  'numbered_list_item',
  'paragraph',
]);

export function extractPlainText(richText?: NotionRichText[]): string {
  if (!Array.isArray(richText)) return '';
  return richText
    .map((segment) => segment.plain_text ?? segment.text?.content ?? '')
    .join('')
    .trim();
}

/**
 * Detecta prefijos de checklist manuales en listas con viñetas o numeradas
 * (ej. "[x] Entregar informe" o "[ ] Revisar servidor").
 */
function parseInlineCheckbox(rawText: string): { text: string; checked: boolean } {
  const checkedMatch = rawText.match(/^\[[xX✓✔]\]\s*(.+)$/);
  if (checkedMatch) {
    return { text: checkedMatch[1].trim(), checked: true };
  }
  const uncheckedMatch = rawText.match(/^\[\s?\]\s*(.+)$/);
  if (uncheckedMatch) {
    return { text: uncheckedMatch[1].trim(), checked: false };
  }
  return { text: rawText.trim(), checked: false };
}

/**
 * Convierte bloques heterogéneos de una página libre de Notion
 * (to_do, viñetas, listas numeradas, párrafos relevantes) en bloques procesables por PULSO.
 */
export function parseNotionBlocks(
  pageId: string,
  blocks: RawNotionBlock[]
): ParsedNotionBlock[] {
  const results: ParsedNotionBlock[] = [];

  for (const block of blocks) {
    if (block.archived || block.in_trash) continue;
    if (!SUPPORTED_BLOCK_TYPES.has(block.type as NotionBlockType)) continue;

    const blockType = block.type as NotionBlockType;
    let rawText = '';
    let checked = false;

    switch (blockType) {
      case 'to_do':
        rawText = extractPlainText(block.to_do?.rich_text);
        checked = Boolean(block.to_do?.checked);
        break;
      case 'bulleted_list_item': {
        const parsed = parseInlineCheckbox(
          extractPlainText(block.bulleted_list_item?.rich_text)
        );
        rawText = parsed.text;
        checked = parsed.checked;
        break;
      }
      case 'numbered_list_item': {
        const parsed = parseInlineCheckbox(
          extractPlainText(block.numbered_list_item?.rich_text)
        );
        rawText = parsed.text;
        checked = parsed.checked;
        break;
      }
      case 'paragraph': {
        const parsed = parseInlineCheckbox(
          extractPlainText(block.paragraph?.rich_text)
        );
        rawText = parsed.text;
        checked = parsed.checked;
        break;
      }
    }

    // Ignorar bloques vacíos o separadores meramente decorativos
    if (!rawText || rawText.length < 2 || /^[-_=*•\s]+$/.test(rawText)) {
      continue;
    }

    results.push({
      notionBlockId: block.id,
      notionPageId: pageId,
      blockType,
      title: rawText,
      checked,
      lastEditedTime: block.last_edited_time,
    });
  }

  return results;
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Sugiere la categoría de PULSO más adecuada para el título de una página de Notion
 * (Universidad, Hogar, Proyectos personales, Empresa, Comandos técnicos, Clientes, etc.).
 */
export function suggestCategoryForNotionPage(
  pageTitle: string,
  categories: Category[]
): string {
  const normalizedTitle = normalizeForMatch(pageTitle);

  for (const cat of categories) {
    const normalizedCat = normalizeForMatch(cat.name);
    if (
      normalizedTitle === normalizedCat ||
      normalizedTitle.includes(normalizedCat) ||
      normalizedCat.includes(normalizedTitle)
    ) {
      return cat.id;
    }
  }

  // Palabras clave auxiliares
  if (/(comando|linux|debian|bash|script|servidor|cli|tecnic)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-comandos')?.id ?? 'cat-otros';
  }
  if (/(uni|clase|examen|tarea|materia|facultad)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-universidad')?.id ?? 'cat-otros';
  }
  if (/(casa|hogar|compra|mercado|limpieza)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-hogar')?.id ?? 'cat-otros';
  }
  if (/(proyecto|personal|idea|app|side)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-proyectos')?.id ?? 'cat-otros';
  }
  if (/(cliente|venta|propuesta|cuenta)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-clientes')?.id ?? 'cat-otros';
  }
  if (/(empresa|negocio|trabajo|oficina|equipo)/.test(normalizedTitle)) {
    return categories.find((c) => c.id === 'cat-empresa')?.id ?? 'cat-otros';
  }

  return categories.find((c) => c.id === 'cat-otros')?.id ?? categories[0]?.id ?? 'cat-otros';
}

export function buildImportPreviewItems(
  pageId: string,
  pageTitle: string,
  blocks: RawNotionBlock[],
  categories: Category[],
  existingActivities: Activity[],
  overrideCategoryId?: string
): NotionImportPreviewItem[] {
  const parsed = parseNotionBlocks(pageId, blocks);
  const byBlockId = new Map(
    existingActivities
      .filter((a) => a.notionBlockId)
      .map((a) => [a.notionBlockId!, a])
  );
  const suggestedCategoryId =
    overrideCategoryId ?? suggestCategoryForNotionPage(pageTitle, categories);

  return parsed.map((block) => {
    const linked = byBlockId.get(block.notionBlockId);
    const suggestedStatus: ActivityStatus = block.checked ? 'completed' : 'pending';
    return {
      notionBlockId: block.notionBlockId,
      notionPageId: pageId,
      notionPageTitle: pageTitle,
      blockType: block.blockType,
      title: block.title,
      checked: block.checked,
      suggestedStatus,
      suggestedCategoryId,
      lastEditedTime: block.lastEditedTime,
      alreadyLinkedActivityId: linked?.id ?? null,
      selected: !linked,
    };
  });
}
