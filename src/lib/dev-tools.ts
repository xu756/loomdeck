export interface DevToolResult {
  id: string
  label: string
  value: string
  action: 'copy' | 'open'
}

/**
 * 极简零干扰开发者微工具（在 ⌘K 命令面板中输入即可实时求值）
 */
export function evaluateQuickDevTools(rawInput: string): DevToolResult[] {
  const input = rawInput.trim()
  if (!input) return []
  const results: DevToolResult[] = []

  // 1. UUID 生成
  if (/^uuid$/i.test(input)) {
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : '00000000-0000-4000-8000-000000000000'
    results.push({
      id: 'tool-uuid',
      label: '生成随机 UUID v4',
      value: generated,
      action: 'copy',
    })
  }

  // 2. 当前时间戳
  if (/^(?:now|ts|timestamp)$/i.test(input)) {
    const now = Date.now()
    results.push(
      {
        id: 'tool-ts-sec',
        label: '当前 Unix 时间戳（秒）',
        value: String(Math.floor(now / 1000)),
        action: 'copy',
      },
      {
        id: 'tool-ts-ms',
        label: '当前 Unix 时间戳（毫秒）',
        value: String(now),
        action: 'copy',
      },
      {
        id: 'tool-ts-iso',
        label: '当前 ISO 8601 时间',
        value: new Date(now).toISOString(),
        action: 'copy',
      }
    )
  }

  // 3. Unix 时间戳解析（10位秒 或 13位毫秒）
  if (/^\d{10}$/.test(input) || /^\d{13}$/.test(input)) {
    const ms = input.length === 10 ? Number(input) * 1000 : Number(input)
    const date = new Date(ms)
    if (!Number.isNaN(date.getTime())) {
      const bjt = new Date(ms + 8 * 60 * 60 * 1000)
        .toISOString()
        .replace('T', ' ')
        .replace(/\.\d{3}Z$/, ' (UTC+8)')
      results.push(
        {
          id: 'tool-ts-bjt',
          label: '时间戳 → 北京时间',
          value: bjt,
          action: 'copy',
        },
        {
          id: 'tool-ts-utc',
          label: '时间戳 → UTC ISO',
          value: date.toISOString(),
          action: 'copy',
        }
      )
    }
  }

  // 4. Base64 编码/解码（b64 xxx / unb64 xxx）
  const b64Match = input.match(/^b64\s+(.+)$/i)
  if (b64Match) {
    try {
      const bytes = new TextEncoder().encode(b64Match[1])
      const encoded = btoa(String.fromCharCode(...bytes))
      results.push({
        id: 'tool-b64-enc',
        label: 'Base64 编码结果',
        value: encoded,
        action: 'copy',
      })
    } catch {
      // ignore
    }
  }

  const unb64Match = input.match(/^unb64\s+(.+)$/i)
  if (unb64Match) {
    try {
      const bin = atob(unb64Match[1].trim())
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
      const decoded = new TextDecoder().decode(bytes)
      results.push({
        id: 'tool-b64-dec',
        label: 'Base64 解码结果',
        value: decoded,
        action: 'copy',
      })
    } catch {
      // ignore
    }
  }

  // 5. URL 编解码（url xxx / unurl xxx）
  const urlEnc = input.match(/^url\s+(.+)$/i)
  if (urlEnc) {
    results.push({
      id: 'tool-url-enc',
      label: 'URL 编码结果',
      value: encodeURIComponent(urlEnc[1]),
      action: 'copy',
    })
  }
  const urlDec = input.match(/^unurl\s+(.+)$/i)
  if (urlDec) {
    try {
      results.push({
        id: 'tool-url-dec',
        label: 'URL 解码结果',
        value: decodeURIComponent(urlDec[1]),
        action: 'copy',
      })
    } catch {
      // ignore
    }
  }

  // 6. DOI 论文直达（10.xxxx/... 或 doi 10.xxxx/...）
  const doiMatch = input.match(/^(?:doi\s*:?\s*)?(10\.\d{4,9}\/[^\s]+)$/i)
  if (doiMatch) {
    results.push({
      id: 'tool-doi-open',
      label: `打开 DOI 文献 (${doiMatch[1]})`,
      value: `https://doi.org/${doiMatch[1]}`,
      action: 'open',
    })
  }

  // 7. JSON 快速格式化 / 压缩
  if (
    (input.startsWith('{') && input.endsWith('}')) ||
    (input.startsWith('[') && input.endsWith(']'))
  ) {
    try {
      const parsed = JSON.parse(input)
      results.push(
        {
          id: 'tool-json-pretty',
          label: '格式化 JSON（复制美化结果）',
          value: JSON.stringify(parsed, null, 2),
          action: 'copy',
        },
        {
          id: 'tool-json-min',
          label: '压缩 JSON（复制单行）',
          value: JSON.stringify(parsed),
          action: 'copy',
        }
      )
    } catch {
      // not valid JSON
    }
  }

  return results
}
