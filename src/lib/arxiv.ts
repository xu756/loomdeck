export interface ArxivPaperMeta {
  arxivId: string
  title: string
  authors: string[]
  year: string
  primaryCategory?: string
}

/**
 * 从 arXiv URL 或纯文本中提取规范 arXiv ID（支持新旧两种格式，如 2401.12345v2 / hep-th/9901001）
 */
export function parseArxivId(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const match =
    trimmed.match(
      /(?:arxiv\.org\/(?:abs|pdf|html|src)\/|arXiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)/i
    ) ||
    trimmed.match(
      /(?:arxiv\.org\/(?:abs|pdf)\/|arXiv:)?([a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)/i
    )
  return match ? match[1].replace(/\.pdf$/i, '') : null
}

export function stripArxivVersion(arxivId: string): string {
  return arxivId.replace(/v\d+$/i, '')
}

export function buildArxivPaperLinks(arxivId: string) {
  const cleanId = stripArxivVersion(arxivId)
  return {
    abs: `https://arxiv.org/abs/${arxivId}`,
    pdf: `https://arxiv.org/pdf/${arxivId}.pdf`,
    ar5iv: `https://ar5iv.labs.arxiv.org/html/${cleanId}`,
    alphaxiv: `https://www.alphaxiv.org/abs/${cleanId}`,
    hfPapers: `https://huggingface.co/papers/${cleanId}`,
  }
}

export function buildArxivPdfFilename(meta: ArxivPaperMeta): string {
  const firstAuthor = (meta.authors[0] || 'Unknown')
    .trim()
    .split(/\s+/)
    .at(-1)
    ?.replace(/[^a-zA-Z0-9_-]/g, '') || 'Author'
  const cleanTitle = meta.title
    .replace(/\s+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 90)
  const year = meta.year || new Date().getFullYear().toString()
  return `[${year}] ${firstAuthor} - ${cleanTitle || meta.arxivId}.pdf`
}

export function buildArxivBibtex(meta: ArxivPaperMeta): string {
  const cleanId = stripArxivVersion(meta.arxivId)
  const firstSurname = (meta.authors[0] || 'author')
    .trim()
    .split(/\s+/)
    .at(-1)
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'paper'
  const firstWord =
    meta.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .find((w) => w.length > 3) || 'arxiv'
  const year = meta.year || new Date().getFullYear().toString()
  const citeKey = `${firstSurname}${year}${firstWord}`
  const authorLine = meta.authors.join(' and ') || 'Unknown'
  const titleLine = meta.title.replace(/\s+/g, ' ').trim()

  return [
    `@article{${citeKey},`,
    `  title={${titleLine}},`,
    `  author={${authorLine}},`,
    `  journal={arXiv preprint arXiv:${cleanId}},`,
    `  year={${year}},`,
    ...(meta.primaryCategory
      ? [`  primaryClass={${meta.primaryCategory}},`]
      : []),
    `  url={https://arxiv.org/abs/${cleanId}}`,
    `}`,
  ].join('\n')
}
