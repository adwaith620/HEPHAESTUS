# Community adapter SDK v1

New ACP identities use the talos- prefix. Existing legacy IDs still validate. Keep the manifest, pinned binary filename and agentInfo.name identical. See [migration](TALOS.md).

Import [src/sdk.ts](../src/sdk.ts) from a source checkout. The v1 host contract exports Adapter, Execution, Connected, Selection, Capabilities, Agent, Response, normalized tool events, token usage, typed Fault codes, manifest and descriptor validators, a deterministic mock and registration helpers. The project remains a private npm package. Recheck changes to this contract before upgrading. A different major SDK descriptor is rejected. Compatible additions are optional.

## Two trust boundaries

A reviewed built-in is trusted TypeScript with full host rights. Implement discover and execute using [the adapter guide](adapters.md), add a reviewed route in [policy.ts](../src/policy.ts), and register the factory at the CLI composition root. No Core edit is necessary. Core binds validated manifests, rejects unknown keys and performs fresh preflight checks. Do not accept code or policy from a registration. Never pass an unreviewed in-process adapter to Core. A process with host privileges can subvert the application.

For a separately installed, owner-reviewed local adapter use [the custom ACP path](ecosystem.md#owner-operated-acp). Use a private OS account and external network and filesystem restrictions. Never treat the descriptor as proof of sandboxing. Review every dependency, lockfile, package license, publisher signature and executable on each platform. Do not point this path at a hosted provider, subscription relay, interpreter or package launcher. The SDK offers no import-from-JSON facility.

Set TALOS_COMMUNITY in the trusted launcher to a descriptor like the following. Replace the digest with the independently verified binary hash. Set TALOS_ACP_CUSTOM_VERSION and the identity and digest pins separately. A mismatch fails closed at registration and on use. The descriptor has no authority to grant memory, tool access, environment variables, credentials, shell commands or a policy exemption.

```json
{"sdk":1,"version":"1.0.0","id":"talos-example","transport":"acp-stdio","platforms":["linux"],"permissions":["prompt"],"auth":"none","sha256":"REPLACE_WITH_VERIFIED_SHA256"}
```

Launch the application only after authorizing the reviewed implementation. Ensure the binary returns the exact identity in initialize, supports ACP v1 and exposes model configuration. Updating requires a new dependency review, version, hash and explicit approval. For removal, retire the instance, stop clients and revoke the permits, descriptor and binary profile. Removing the descriptor alone leaves any separately authorized custom profile in place.

## Contract example

```ts
import { mock, type Adapter } from './src/sdk.ts'
import { checkAdapter } from './src/sdk-testing.ts'

const echo: Adapter = {
  ...mock,
  async execute(request) {
    request.signal.throwIfAborted()
    return { output: request.prompt, reported: request.configured }
  },
}
await checkAdapter(echo, {
  name: 'Example', adapter: 'mock', provider: 'offline', model: 'mock-v1',
}, 'hello', 'hello')
```

Use the synthetic slot only for offline tests. Run `npm run test:contracts` for deterministic discovery, negative settings, streams, session continuity, event filtering, cancellation, malformed peers, quota, identity, permission denial, endpoint and lifecycle coverage. The helper invokes real methods, so never register provider credentials in CI. Also run `npm run verify` and `npm run test:studio` to exercise memory, approval, failure recovery and orchestration. See [test/sdk.test.ts](../test/sdk.test.ts) and [test/managed.test.ts](../test/managed.test.ts).

A capability descriptor distinguishes configured, reported, supported, unsupported and unknown. Platform fields describe host targets. Runtime settings, plan entitlement, native tools and model weights need separate verification. Report usage only when returned by the upstream. Preserve the difference between native and process sessions. Log only bounded event metadata. Isolate crashes and propagate cancellation through every operation. Production qualification needs independent approval of policy evidence, platform tests and a minimal authorized live run.
