# Connection troubleshooting

Start with `node src/cli.ts doctor`, `node src/cli.ts policies` and the [current matrix](matrix.md). Check the launcher that started Studio. Refreshing the browser does not reload its environment. Never post environment dumps, links containing a Studio token, native histories or database files.

| Result | Next check |
| --- | --- |
| PERMIT_REQUIRED | Review [conditions](PROVIDER_COMPLIANCE.md). Select exactly one applicable authentication method per profile and mode. Registration uses single. Workflow requires a separate declaration. |
| PENDING_REVIEW, PROHIBITED or POLICY_CHANGED | Stop. Do not rename the profile or route through a gateway. A source review is required. Check the host clock. |
| NATIVE_MISSING or INTEGRITY_FAILED | Check the official standalone installation, platform, direct executable name, digest and ACP identity. Recheck the publisher after an update. A shim or registry entry is insufficient. |
| INVALID_CAPABILITIES or PROTOCOL_ERROR | Check ACP version and model selector. A legacy model menu may be incompatible. Never silently substitute a model. |
| AUTH_REQUIRED or PERMISSION_DENIED | Check the native login or dedicated API key in its own client. Compare the account type to the declaration. Check workspace and memory grants separately. Never weaken native controls. |
| INVALID_ENDPOINT | Match the exact [profile](ecosystem.md) including scheme, port, path and authorized host. Verify local listener ownership. Redirects are refused. |
| QUOTA_EXHAUSTED | Stop affected work. Check the local request limit, billing and provider reset guidance. No automatic retry. |
| SELECTION_MISMATCH | Compare provider-reported ID and effort to the requested values. Reject a router or mutable alias. Re-discover supported options. |
| SESSION_UNAVAILABLE | Check workspace, identity, revision, native history and process lifetime. Start a new chat explicitly if resumption is unavailable. Do not automatically replay tasks. |
| RESOURCE_LIMIT | Inspect request size, context, response size, tool rounds and concurrent processes. Reduce or split work deliberately. |
| Restoring a previous build | Stop clients. Use the [pre-upgrade backup](release.md) in a separate home. Keep the current database and vault intact. |

On Windows the native presets require direct .exe files. On Linux and macOS check execute permission, supported architecture and native provider availability. A Studio catalogue entry shows client targets. It cannot guarantee a vendor ships for that OS.
