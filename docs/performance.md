# Performance evaluation

See the [Phase 9 performance results](PHASE_9_REPORT.md#performance) for TALOS Studio startup, resource usage and repeat dispatch benchmarks.

Measurements below were collected on Windows x64, Node 26.4.0, on 16 December 2026. Keep runtime, machine, power settings and storage comparable when repeating them. CI runs only the offline workload.

## v0.8.0 repeat · 19 December 2026

On Windows x64 and Node 26.4.0, we repeated the workload below with the verified rc.1 source and the stable checkout. An initial comparison overlapped the test suite and showed higher stable dispatch medians of 15.207 and 12.798 ms. The table gives a second comparison after the suite finished. All times are milliseconds.

| Run order | Task median / p95 | Workflow median / p95 | First timeline | Poll median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 0.8.0 | 9.731 / 12.120 | 33.539 / 38.403 | 16.230 | 1.168 / 1.920 |
| rc.1 | 9.477 / 11.865 | 28.970 / 37.424 | 12.322 | 0.746 / 1.402 |
| rc.1 | 8.361 / 10.505 | 22.793 / 31.450 | 10.427 | 0.739 / 1.179 |
| 0.8.0 | 7.301 / 10.555 | 25.372 / 30.521 | 10.821 | 0.831 / 1.472 |

The observed task and workflow ranges overlapped. Poll medians were higher on both stable runs. The sample size and changing host load limit conclusions. These measurements exclude startup, including the new schema checks.

## Local work

Run `npm run benchmark`. The script creates a disposable on-disk store, warms up ten tasks, measures 250 serial mock tasks and runs 50 one-step workflows with 24 KiB synthetic outputs. It checks the task and flow counts on the first timeline read and each subsequent poll. Repeated reads include JSON serialization. Browser rendering and HTTP are excluded.

| Operation | Samples | Before median / p95 (ms) | Candidate median / p95 (ms) |
| --- | ---: | ---: | ---: |
| Task | 250 | 9.957 / 11.269 | 8.037 / 10.442 |
| Workflow | 50 | 33.040 / 37.219 | 25.142 / 30.710 |
| First timeline read | 1 | 38.730 / — | 11.071 / — |
| Repeated timeline read | 50 | 34.611 / 41.563 | 0.745 / 1.317 |

The baseline used the Phase 6 runtime with the same workload. SQLite now projects completed workflow summaries. One cached timeline is keyed by workspace, database changes on other connections and writes on this connection. Readers receive copies. Active workflows retain owner checks. The cache benefits unchanged histories. Writes, larger stores and frequent workspace changes can still make polling expensive. Disk variability affects all timings, especially task and workflow writes.

## Native pairs

Follow the [live setup](native.md#live-tests) to select explicit models and effort. Set `TALOS_LIVE` to `codex`, `antigravity` or `both`. Run `npm run benchmark:live`. Each agent uses two turns per pair plus registration discovery. `LIVE_PAIRS` defaults to 2 and accepts 1 through 10. Use only with permission to consume quota.

The direct path calls the native harness through its adapter without Core. The mediated path uses Core with a disk store. Both paths use the same native protocol client, empty working directory, sandbox settings, no memory, fresh sessions and the same random-code prompt per pair. The first order is randomized, then alternated. The script checks streaming, exact output and reported model and effort. It times the first text delta and the completed call including cleanup. Registration is outside the timer.

| Harness and path | Pair 1 first / complete (ms) | Pair 2 first / complete (ms) |
| --- | ---: | ---: |
| Codex direct | 4892 / 5267 | 4584 / 4910 |
| Codex Core | 5419 / 5745 | 4544 / 4820 |
| Antigravity direct before | 7995 / 9075 | 9045 / 9906 |
| Antigravity Core before | 14498 / 15287 | 15847 / 16718 |
| Antigravity direct after | 8526 / 9539 | 7598 / 8509 |
| Antigravity Core after | 7439 / 8233 | 8647 / 9198 |

Codex CLI 0.178.0-alpha.5 used gpt-6.3-astra at low effort. Antigravity 1.5.32 used gemini-4-hydrogen at low effort. The initial Antigravity run exposed duplicate ACP startup. The candidate negotiates and dispatches within one connection. A fixture asserts the process count for fresh and resumed turns. The Codex path retains separate discovery.

These small samples only support diagnosis. They cannot establish tail latency, native CLI UI performance, inference quality, token use or a guaranteed speedup. No provider usage figures were available in this test. For regressions first check exact selection, stream completeness, permissions and output. Repeat slower timings on the same host, including a larger approved sample before setting latency thresholds.
