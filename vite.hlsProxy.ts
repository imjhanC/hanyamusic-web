import { Readable } from 'node:stream'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'

const PROXY_PREFIX = '/yt-hls-proxy'

function isAllowedStreamUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return false
    const host = url.hostname.toLowerCase()
    return host === 'googlevideo.com' || host.endsWith('.googlevideo.com')
  } catch {
    return false
  }
}

function targetFrom(req: IncomingMessage) {
  const raw = req.url || ''
  const queryIndex = raw.indexOf('?')
  if (!raw.startsWith(PROXY_PREFIX) || queryIndex === -1) return null
  return new URLSearchParams(raw.slice(queryIndex + 1)).get('url')
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.end('Method not allowed')
    return
  }

  const target = targetFrom(req)
  if (!target || !isAllowedStreamUrl(target)) {
    res.statusCode = 400
    res.end('Unsupported stream URL')
    return
  }

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: '*/*',
  }
  if (typeof req.headers.range === 'string') headers.Range = req.headers.range

  const upstream = await fetch(target, { headers, redirect: 'follow' })
  if (!isAllowedStreamUrl(upstream.url)) {
    res.statusCode = 502
    res.end('Unsupported stream redirect')
    return
  }

  res.statusCode = upstream.status
  res.setHeader('Cache-Control', 'no-store')
  // fetch() already decompresses the body, so the upstream content-length is the
  // compressed size and would cut the playlist off mid-URL.
  const contentType = upstream.headers.get('content-type')
  if (contentType) res.setHeader('Content-Type', contentType)
  if (!upstream.headers.get('content-encoding')) {
    const contentLength = upstream.headers.get('content-length')
    if (contentLength) res.setHeader('Content-Length', contentLength)
    const contentRange = upstream.headers.get('content-range')
    if (contentRange) res.setHeader('Content-Range', contentRange)
  }
  const acceptRanges = upstream.headers.get('accept-ranges')
  if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges)

  if (req.method === 'HEAD' || !upstream.body) {
    res.end()
    return
  }

  const stream = Readable.fromWeb(upstream.body as NodeReadableStream<Uint8Array>)
  stream.on('error', () => {
    if (!res.headersSent) res.statusCode = 502
    res.destroy()
  })
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

export function youtubeHlsProxy(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!(req.url || '').startsWith(PROXY_PREFIX)) {
      next()
      return
    }
    handle(req, res).catch(() => {
      if (!res.headersSent) {
        res.statusCode = 502
        res.end('Stream proxy failed')
      }
    })
  }

  return {
    name: 'youtube-hls-proxy',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
