// Opt-in HTTPS test only. No host trust-store changes. All identities are disposable.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join, isAbsolute } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:https'
import { once } from 'node:events'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import assert from 'node:assert/strict'

const random = () => randomBytes(32).toString('base64url')
export async function oauthLab(dir) {
  const source = process.env.TALOS_TEST_ISSUER
  if (!source || !isAbsolute(source) || process.env.TALOS_LIVE !== 'remote-oauth')
    throw Error('Select an isolated issuer installation.')
  const locate = createRequire(join(source, 'package.json'))
  const { Provider } = await import(pathToFileURL(locate.resolve('oidc-provider')))
  const before = getCACertificates('default')
  const certFile = join(dir, 'tls.pem'),
    keyFile = join(dir, 'local.key')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      keyFile,
      '-out',
      certFile,
    ],
    { stdio: 'ignore', windowsHide: true },
  )
  const cert = readFileSync(certFile, 'utf8')
  const tls = { cert, key: readFileSync(keyFile) }
  const auth = createServer(tls),
    edge = createServer(tls)
  async function listen(server) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    return 'https://127.0.0.1:' + server.address().port
  }
  async function close() {
    setDefaultCACertificates(before)
    for (const s of [edge, auth])
      if (s.listening) {
        const closed = once(s, 'close')
        s.close()
        s.closeAllConnections()
        await closed
      }
  }
  try {
    setDefaultCACertificates([cert])
    const issuer = await listen(auth),
      endpoint = await listen(edge),
      resource = endpoint + '/mcp'
    const redirect = 'http://127.0.0.1:44821/callback'
    const client = 'talos-test',
      subject = 'test-owner',
      gate = random(),
      resourceSecret = random()
    const provider = new Provider(issuer, {
      clients: [
        {
          client_id: client,
          token_endpoint_auth_method: 'none',
          redirect_uris: [redirect],
          grant_types: ['authorization_code'],
          response_types: ['code'],
        },
        {
          client_id: 'resource',
          client_secret: resourceSecret,
          token_endpoint_auth_method: 'client_secret_basic',
          redirect_uris: [redirect],
        },
      ],
      cookies: { keys: [random()] },
      features: {
        devInteractions: { enabled: false },
        resourceIndicators: {
          enabled: true,
          getResourceServerInfo(_ctx, aud) {
            if (aud !== resource) throw Error('Unexpected test audience')
            return { scope: 'talos.mcp', audience: resource, accessTokenFormat: 'opaque' }
          },
        },
        introspection: { enabled: true, allowedPolicy: (_ctx, c) => c.clientId === 'resource' },
        revocation: { enabled: true, allowedPolicy: (_ctx, c, t) => t.clientId === c.clientId },
      },
      pkce: { required: () => true },
      interactions: { url: (_ctx, info) => '/interaction/' + info.uid },
      findAccount: async (_ctx, accountId) => ({ accountId, claims: async () => ({ sub: accountId }) }),
    })
    const handler = provider.callback()
    auth.on('request', async (req, res) => {
      if (req.headers.host !== new URL(issuer).host || req.headers.origin) {
        res.writeHead(403).end()
        return
      }
      if (!req.url.startsWith('/interaction/')) return handler(req, res)
      // Only the test driver can simulate login and consent, never external users.
      if (req.headers['x-lab'] !== gate) {
        res.writeHead(403).end()
        return
      }
      try {
        const info = await provider.interactionDetails(req, res)
        const accountId = req.headers['x-identity'] === 'other' ? 'other' : subject
        if (info.prompt.name === 'login')
          return await provider.interactionFinished(req, res, { login: { accountId } })
        assert.equal(info.prompt.name, 'consent')
        const grant = new provider.Grant({ accountId, clientId: client })
        grant.addResourceScope(resource, 'talos.mcp')
        await provider.interactionFinished(req, res, { consent: { grantId: await grant.save() } })
      } catch {
        res.writeHead(400).end()
      }
    })
    process.env.TALOS_MCP_OAUTH = JSON.stringify({
      issuer,
      resource,
      introspection: issuer + '/token/introspection',
      client,
      subject,
    })
    process.env.TALOS_MCP_INTROSPECTION_BASIC = Buffer.from('resource:' + resourceSecret).toString('base64')
    async function connect(local) {
      assert.match(local, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
      edge.on('request', async (req, res) => {
        const metadata = req.method === 'GET' && req.url === '/.well-known/oauth-protected-resource/mcp'
        if (
          req.headers.host !== new URL(endpoint).host ||
          req.headers.origin ||
          !(metadata || (req.method === 'POST' && req.url === '/mcp'))
        ) {
          res.writeHead(403).end()
          return
        }
        try {
          const headers = new Headers()
          for (const name of [
            'accept',
            'authorization',
            'content-type',
            'mcp-protocol-version',
            'mcp-method',
            'mcp-name',
          ])
            if (req.headers[name]) headers.set(name, req.headers[name])
          const response = await fetch(new URL(req.url, local), {
            method: req.method,
            headers,
            redirect: 'error',
            ...(!metadata && { body: req, duplex: 'half' }),
          })
          for (const h of ['www-authenticate', 'content-type'])
            if (response.headers.has(h)) res.setHeader(h, response.headers.get(h))
          res.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()))
        } catch {
          res.writeHead(502).end()
        }
      })
      const challenge = await fetch(resource, { method: 'POST' })
      assert.equal(challenge.status, 401)
      assert.ok(
        challenge.headers
          .get('www-authenticate')
          ?.includes(endpoint + '/.well-known/oauth-protected-resource/mcp'),
      )
      assert.equal((await fetch(endpoint + '/control', { method: 'POST' })).status, 403)
      const meta = await (await fetch(endpoint + '/.well-known/oauth-protected-resource/mcp')).json()
      assert.deepEqual(meta.authorization_servers, [issuer])
      assert.equal(meta.resource, resource)
      const discovery = await (await fetch(issuer + '/.well-known/openid-configuration')).json()
      assert.equal(discovery.issuer, issuer)
      assert.equal(discovery.authorization_endpoint, issuer + '/auth')
      async function authorize(identity) {
        const verifier = random(),
          state = random()
        const params = new URLSearchParams({
          response_type: 'code',
          client_id: client,
          redirect_uri: redirect,
          scope: 'talos.mcp',
          resource,
          state,
          code_challenge_method: 'S256',
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        })
        let url = new URL(issuer + '/auth?' + params)
        const jar = new Map()
        for (let i = 0; i < 12 && url.origin === issuer; i++) {
          const response = await fetch(url, {
            redirect: 'manual',
            headers: {
              'x-lab': gate,
              'x-identity': identity,
              cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
            },
          })
          for (const value of response.headers.getSetCookie()) {
            const [k, ...v] = value.split(';')[0].split('=')
            jar.set(k, v.join('='))
          }
          if (!response.headers.has('location'))
            throw Error('Authorization failed at ' + url.pathname.split('/')[1] + ' HTTP ' + response.status)
          url = new URL(response.headers.get('location'), issuer)
        }
        assert.equal(url.origin + url.pathname, redirect)
        assert.ok(url.searchParams.get('state') === state)
        const code = url.searchParams.get('code')
        if (!code) throw Error('Issuer rejected authorization: ' + url.searchParams.get('error'))
        const exchange = await fetch(issuer + '/token', {
          method: 'POST',
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            code_verifier: verifier,
            redirect_uri: redirect,
            client_id: client,
            resource,
          }),
        })
        const issued = await exchange.json()
        if (!issued.access_token) throw Error('Token exchange failed: ' + issued.error)
        return issued.access_token
      }
      const token = await authorize(subject)
      const other = await authorize('other')
      const denied = await fetch(resource, { method: 'POST', headers: { authorization: 'Bearer ' + other } })
      assert.equal(denied.status, 401)
      console.log('Rejected valid token for a different subject')
      console.log('Local HTTPS gateway, discovery, authorization code and PKCE passed')
      return {
        url: resource,
        token,
        async revoke() {
          const result = await fetch(issuer + '/token/revocation', {
            method: 'POST',
            body: new URLSearchParams({ client_id: client, token }),
          })
          assert.ok(result.ok)
          const denied = await fetch(resource, { method: 'POST', headers: { authorization: 'Bearer ' + token } })
          assert.equal(denied.status, 401)
          console.log('Issuer revocation enforced by the MCP resource server')
        },
      }
    }
    return { close, connect }
  } catch (error) {
    await close()
    throw error
  }
}
