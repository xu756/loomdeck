import { describe, expect, it } from 'vitest'
import {
  buildArxivBibtex,
  buildArxivPaperLinks,
  buildArxivPdfFilename,
  parseArxivId,
} from './arxiv'
import {
  buildDockerDaemonJson,
  buildHuggingFaceCommand,
  getPackageMirrorSnippets,
  parseHuggingFaceResource,
  rewriteDockerManifest,
} from './dev-mirrors'
import { evaluateQuickDevTools } from './dev-tools'
import {
  buildSearchTargetUrl,
  DEFAULT_SEARCH_SETTINGS,
  parseBangSearchQuery,
} from './search-engines'

describe('Hugging Face & Docker batch mirrors', () => {
  it('parses Hugging Face model, dataset, and file paths cleanly', () => {
    const model = parseHuggingFaceResource('Qwen/Qwen2.5-7B-Instruct')
    expect(model.valid).toBe(true)
    expect(model.kind).toBe('model')
    expect(
      buildHuggingFaceCommand({
        mirrorHost: 'hf-mirror.com',
        resource: model,
        mode: 'hf_cli',
      })
    ).toContain('HF_ENDPOINT=https://hf-mirror.com huggingface-cli download')

    const ds = parseHuggingFaceResource(
      'https://huggingface.co/datasets/openai/gsm8k'
    )
    expect(ds.valid).toBe(true)
    expect(ds.kind).toBe('dataset')
    expect(
      buildHuggingFaceCommand({
        mirrorHost: 'hf-mirror.com',
        resource: ds,
        mode: 'hf_cli',
      })
    ).toContain('--repo-type dataset')
  })

  it('batch rewrites Dockerfile FROM and compose image lines', () => {
    const raw = [
      'FROM python:3.12-slim AS builder',
      'FROM scratch',
      'image: pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime',
    ].join('\n')
    const { output, replacedCount } = rewriteDockerManifest(
      raw,
      'v4.gh-proxy.org'
    )
    expect(replacedCount).toBe(2)
    expect(output).toContain('FROM v4.gh-proxy.org/docker/python:3.12-slim AS builder')
    expect(output).toContain('FROM scratch')
    expect(output).toContain(
      'image: v4.gh-proxy.org/docker/pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime'
    )
    expect(buildDockerDaemonJson('v4.gh-proxy.org')).toContain(
      'https://v4.gh-proxy.org/docker'
    )
    expect(getPackageMirrorSnippets('tuna').length).toBeGreaterThanOrEqual(6)
  })
})

describe('arXiv helper utilities', () => {
  it('extracts arXiv ID, builds BibTeX, clean PDF filename & external links', () => {
    expect(parseArxivId('https://arxiv.org/abs/1706.03762v7')).toBe('1706.03762v7')
    const links = buildArxivPaperLinks('1706.03762v7')
    expect(links.ar5iv).toBe('https://ar5iv.labs.arxiv.org/html/1706.03762')
    expect(links.alphaxiv).toBe('https://www.alphaxiv.org/abs/1706.03762')
    expect(links.hfPapers).toBe('https://huggingface.co/papers/1706.03762')

    const meta = {
      arxivId: '1706.03762v7',
      title: 'Attention Is All You Need',
      authors: ['Ashish Vaswani', 'Noam Shazeer'],
      year: '2017',
      primaryCategory: 'cs.CL',
    }
    expect(buildArxivPdfFilename(meta)).toBe(
      '[2017] Vaswani - Attention Is All You Need.pdf'
    )
    const bib = buildArxivBibtex(meta)
    expect(bib).toContain('@article{vaswani2017attention,')
    expect(bib).toContain('arXiv:1706.03762')
  })
})

describe('Academic search bangs & developer micro-tools', () => {
  it('routes !ar, !gs, !hf, !doi, and bare DOI / arXiv IDs accurately', () => {
    expect(parseBangSearchQuery('!ar diffusion')?.label).toBe('arXiv')
    expect(
      buildSearchTargetUrl('!doi 10.1038/s41586-021-03819-2', DEFAULT_SEARCH_SETTINGS)
    ).toBe('https://doi.org/10.1038/s41586-021-03819-2')
    expect(
      buildSearchTargetUrl('2401.12345', DEFAULT_SEARCH_SETTINGS)
    ).toBe('https://arxiv.org/abs/2401.12345')
  })

  it('evaluates quick dev tools (UUID, timestamp, Base64, JSON)', () => {
    expect(evaluateQuickDevTools('uuid')[0]?.value).toMatch(/^[0-9a-f-]{36}$/i)
    expect(evaluateQuickDevTools('1700000000').length).toBe(2)
    expect(evaluateQuickDevTools('b64 hello')[0]?.value).toBe('aGVsbG8=')
    expect(evaluateQuickDevTools('unb64 aGVsbG8=')[0]?.value).toBe('hello')
    expect(evaluateQuickDevTools('{"a":1}').length).toBe(2)
  })
})
