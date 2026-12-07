# RESUME — Everything Exactus transforms, fixes, and checks

Exactus is a standalone, project-agnostic audit-and-repair toolkit. A bare
`exactus` / `check` run resolves a project root, executes a pipeline of tools
against it, and writes normalized report bundles (`result.json`, `result.md`,
`result_web/`, `ARTIFACTS/`) under `EXACTUS_RESULTS/`. Every mutation is
guarded: audit-only modes (`--no-fix`, `--dry`, `--simple`, `--read-only`),
per-stage opt-outs (`--no-<stage>`), AST/parse validation before writes,
atomic per-file edits, and full-tree rollback when a mutating phase fails.

This document inventories every transformation, automatic fix, and check the
tool performs.

---

## 1. Orchestrator-level transformations (`exactus/__main__.py`)

| Behavior | What it does |
|---|---|
| iCloud duplicate reconciliation | On startup, on completion, and before packaging/building/launching the offline bundle, numbered sync copies (`folder 2` beside `folder`) are reconciled: identical files removed, unique files moved into the canonical folder, same-name different-content files preserved under `.icloud-conflicts/`, then the duplicate folder removed. Directory symlinks and unmatched folders are retained. |
| Virtualenv re-exec | When the target project has a `.venv`/`venv`/`env`/`.env` and none is active, the process re-execs into it. A pre-3.13 venv is exported as `EXACTUS_PROJECT_PYTHON` so `coverage-tests` uses it for the project's tests instead. |
| Stale-bundle warning | `exactus/bundle/freshness.py` compares a packaged executable's fingerprint against its source tree and warns when the bundle may be stale. |
| Shell completion | The first ordinary run installs grammar-aware TAB completion for Bash/Zsh/Fish/PowerShell user profiles and refreshes it when the bundle or launcher changes; `check completion …` prints/installs/diagnoses/uninstalls registrations. |
| Run registry & cleanup | `EXACTUS_RESULTS/.runtime/runs.db` (SQLite WAL) tracks live runs, terminates stale writers on conflicting outputs, and is bounded by `--runtime-max-runs`/`--runtime-max-size`. `--kill`/`--kill-all` terminate live runs; `--clear` wipes the results tree. |
| Process supervision | `--entrypoint`/`--server` shortcuts spawn or adopt loopback servers (identity ping `/_exactus_ping`, state in `~/.cache/exactus-tools/servers/`), export `EXACTUS_HOST`/`EXACTUS_PORT`/`HOST`/`PORT`, and terminate what they started on exit. `--status`/`--status-all` report live runs as JSON. |

## 2. `lints` — the transform engine

`lints` is the only tool that rewrites source. In fix mode it runs a staged
pipeline; every stage has an off switch and every write is validated.

### 2.1 Refactoring stages (run before linting)

| Stage | Transformation |
|---|---|
| `group_final` (`exactus/packages/group_final`) | Moves provably safe module-level `Final` constants into a grouped `Constants` class and rewrites all references to `Constants.<name>` — AST-resolved, never text-guessed. Disabled by `--no-group-final`. |
| `organize` (`exactus/packages/organize`) | Reorders class methods into a canonical semantic order, preserving original source text (no `ast.unparse`): Python — `__new__`, `__init__`, classmethods, properties, staticmethods, public methods, magic methods, then private variants; JavaScript — constructor, public/private static accessors/methods, public/private accessors/methods via a Node/Espree script, with fields/static blocks/computed names as hard barriers. Getter/setter pairs stay adjacent. Per-file trace states: `changed`/`would change`/`unchanged`/`skipped: unparseable`. Disabled by `--no-organize`. |
| `SourceCleaner` | Normalizes whitespace and blank lines across `.py/.pyi/.js/.jsx/.mjs/.cjs/.css/.html/.htm`; CSS/HTML go through Prettier, JS through `eslint --fix` (project config first, materialized fallback `eslint.config.mjs` enabling `arrow-body-style`, `curly`, `@stylistic/*` when resolvable). Raw-text elements (`pre`, `textarea`, `script`, `xmp`, `listing`) are preserved. |

### 2.2 Stabilization loop (Ruff convergence)

`exactus/packages/all_lints` runs `ruff format` → `ruff check --fix` cycles to a
verified fixed point: byte-identical output alone is not enough — read-only
`format --check` must also pass. Repeated per-file states abort as oscillation,
except proven format-then-revert signatures which become "format-locked".
Every Ruff subprocess is checked; exit `1` reports findings, higher exits and
launch failures raise `RuffExecutionError`.

### 2.3 Long-line repair (`long_lines.py`)

After each Ruff cycle, lines still over the configured width are repaired in
place — 12 ordered strategies, first strictly-improving AST-validated win:
expand semicolon statements, hoist trailing comments, wrap comments, reflow
docstrings (Google/NumPy/Sphinx), split multiline/plain/f-string literals,
parenthesize imports/`with`/conditions/`for`/`case`/assignments/`return`/
`yield`/`assert`/`raise`/annotations/decorators, wrap widest long expression.
Residuals surface as `custom_python_long_lines` (`E501` rows + `healed` list).
Disabled by `--no-long-lines`.

### 2.4 Python conventions pass

| Sub-stage | Transformation |
|---|---|
| `python_simplify` | Conservative, scope-aware Python 3.13 AST rewrites limited to directly adjacent statements in one function body — one evaluation of the original expression, unchanged control flow. Every proposal records a stable rule id + safety justification; rejected candidates record skip reasons. `--no-python-simplify`. |
| `string_transform` | `dedent(...)` calls over plain literals fold into dedented literals; over-width literals split within Ruff's line length; f-string calls expand where safe. All rewrites AST-validated. `custom_python` findings. |
| `embedded_strings` | Multiline strings and complete f-strings (incl. implicit concatenations) render as physical triple-quoted literals — lossless mode verified against the full AST (values, interpolations, conversion flags, format specs, docstrings, comments, encoding preserved byte-for-byte). `--format-embedded` additionally formats embedded HTML/JS/CSS/Python via Prettier/Ruff but changes string contents, so it requires `--allow-value-changes`. Unrenderable candidates become `LiteralIssue` records. `--no-embedded-strings`. |

### 2.5 JavaScript transformations

| Sub-stage | Transformation |
|---|---|
| `js_delimiters` | Removes unnecessary parentheses/braces via Node syntax validation: single arrow params, arrow return blocks (incl. object-literal returns), redundant grouping, precedence-aware grouping, control-flow braces. Protected regions (strings, comments, template literals, optional chains, lexical declarations) are never touched; delimiters retained where removal would change semantics. Idempotent; `--no-delimiters`. |
| `js_function_blocks` | Modernizes function/method blocks to compact arrow or `static` notation via Node/Espree (`analyze`/`convert` actions). Instance methods are never auto-promoted to `static`. `--no-notation`. |

### 2.6 Shebang/executable healing (`shebang.py`)

Mirrors Ruff `EXE001`/`EXE002`: executable file without shebang, or shebang
file without the exec bit. `shebang.heal` repairs mismatches —
`exec_no_shebang` chooses `add-shebang`/`drop-exec`, `shebang_no_exec` chooses
`add-exec`/`drop-shebang`. `--no-shebang-heal`, `--exec-no-shebang`.

### 2.7 Guarded type inference (`pyrefly infer`)

In fix mode, `pyrefly infer` auto-inserts inferred annotations behind a
snapshot/regression/rollback contract: pre-inference Ruff/BasedPyright issue
baselines are recorded; inference results that introduce regressions are
rolled back (restoring sources and removing created files). `--no-infer`,
`--dry`/`--no-fix` degrade it to an audit-only `pyrefly` check.

### 2.8 Safety net

`workspace.py`/`source_transaction.py` stage all mutations in an isolated
copy with size/file bounds; `source_merger.live` performs conflict-aware
three-way merges so concurrent user edits are reconciled rather than
clobbered. If the clean/lint phase mutates files and later fails, the tree is
restored to its pre-run state.

### 2.9 `lints` checks (what it audits)

| Check | Coverage |
|---|---|
| `all_lints` | Ruff (code + docstring lanes), BasedPyright, pyrefly, TypeScript `tsc` (strict `checkJs` over JS honoring `jsconfig.json`/`tsconfig.json` or a generated scoped `.exactus_tsconfig.json`), ESLint, Stylelint, HTMLHint — merged into one diagnostic report over a shared worker pool (`--workers N`). |
| `custom_compliance` | No-concealment rules: rejects `noqa`/`type: ignore`/diagnostic-disable comments, `typing.Any`/`object` escape hatches, and lint/type-check suppression configured in `pyproject.toml` (with an allowlist for approved Ruff ignores). Suppression markers and escape-hatch annotations are understood so legitimate uses aren't flagged. |
| `custom_css` / `css_naming` | Five-layer custom-property token graph (`PRIMARY`/`DYNAMIC`/`BASE`/`CATALOG`/SEMANTIC terminal): literal-only inputs, derivation order, terminal declarations must read exactly one SEMANTIC `var()`; rules `CSS100`–`CSS125` plus numbered-family naming audit. `--css-context-word` adds forbidden component words. |
| `custom_javascript_delimiters` | `DEL001` per file carrying removable delimiters (audit mode). |
| `custom_javascript_notation` | `JSN001` per file carrying a modernizable callable (audit mode). |
| `custom_shebang` | Shebang/exec-bit agreement, `EXE001`/`EXE002` semantics. |
| `custom_python` | Python conventions findings from the simplify/string/embedded passes. |

`--simple` runs only the `all_lints` audit and skips every mutation stage.

## 3. `kwargs-typehints` — policy enforcement + safe auto-heal

A semantic analyzer (repo-wide module/class/signature index, typeshed stubs,
live `inspect.signature`, capability index) enforcing three contracts:

1. **Keyword calls** — positional args binding to keyword-capable params must
   be `name=value`.
2. **Explicit imports** — bare `import pkg.mod` forbidden; must be
   `from pkg.mod import Symbol`.
3. **Explicit typing** — annotations on variables, attributes, parameters,
   returns anywhere syntax permits (`--strict` also reports loop/with/except/
   match/comprehension targets).

**Auto-heals (on by default, `--dry` for report-only):**

- `keyword-argument` — inserts only `param=` before the argument at a
  uniquely matched call site (pure insertion, formatting preserved).
- `bare-import` — replaces the `import` statement with the proven
  `from … import …` form plus all verified use-site replacements, applied
  atomically per file.
- `bare-import-use` — individual use-site replacements, reported for review.

Every candidate file is reparsed before writing; unparseable or unchanged
results write nothing. Type-hint findings are **never** healed. The run loops
discover→index→scan→resolve→heal→stabilize until source fingerprints are
stable, so the report describes post-repair sources. Builtin callables are
fuzzed for argument types into `ARTIFACTS/heuristics.json`; optional
`--write-capability-index` regenerates `CAPABILITY_INDEX.json`.

## 4. `readme` — README inventory audit + healing

Audits that every directory's README documents the files and subdirectories
it actually contains, and measures Markdown file/byte/line totals, README
counts, largest/smallest sizes, and source directories lacking a README.

**Healing (default on):** refreshes the managed
`<!-- exactus:inventory:start/end -->` section of every eligible README,
deepest directory first. File summaries come from Python docstrings or JS/CSS
JSDoc; folder summaries from the child README intro; filename-based fallback
when missing. Legacy `audit:inventory` and duplicate inventory blocks are
consolidated; authored prose outside the markers is preserved; unchanged
files aren't rewritten. `--dry` checks without writing.

## 5. `coverage-tests` (aliases `coverage`, `tests`)

Runs the project's tests once — pytest plus a `node:test` lane for JS tests —
producing a combined coverage + test report and per-group shard reports under
`EXACTUS_RESULTS/COVERAGE_TESTS/` (`COVERAGE/`, `TESTS/<group>/`). Shards split
by local import graph (`--shard-by node|file`, `--jobs`) for accurate per-group
coverage; `--shard-by node` distributes node IDs so one large module can't
dominate a worker.

**Checks/gates:**

- Total coverage floor `--fail-under` (default 90%).
- Per-file floor `--per-file-minimum` (default 80%; `0` disables) — lists
  every file below it.
- `coverage-meaningful` gate — `exactus/packages/meaningful` classifies
  unreached/sub-threshold sources; meaningful files below thresholds need an
  associated test or an explicit excuse.
- Skip identities/reasons preserved via a pytest plugin; failure tracebacks
  mapped to file/line.
- HTML report embeds `--context-lines N` source context (default 3) with a
  slider.
- Evidence validation: complete run, matching hash, floors enforced.

## 6. `docs` — documentation contract audit

For every module, class, function, method and callable: docstring/JSDoc must
**exist**, have a useful summary, and **match the code** — parameters,
returns, yields, raises and class attributes reconciled against signature and
body. Every finding carries a generated docstring/JSDoc skeleton to paste in.
Python analyzed via `ast` (Google style); JS via a pure-Python structural
lexer (no JS parser) plus `node --check` syntax validation (`--no-js-check` to
disable). Reports analyzed files/lines/symbols and documentation coverage.

## 7. `frontend` — browser functional checks
Executes saved `.exactus` Studio flows headlessly through the shared
`exactus.record` engine: JUnit-style per-flow results (passed/failed/
cancelled/skipped), screenshots, and console/page-error diagnostics across
device/theme lanes. `--url` runs against an existing app; `--entrypoint`/
`--server` start one first. `--max-states` bounds clickable-state capture.

## 8. `record` — session recording, replay, audit

Records interactive Playwright actions in-page (`action_recorder.js` →
NDJSON protocol → `LocatorCandidate` actions), normalizes/compiles them into
`.exactus` flows, replays them deterministically (typed variables, run
snapshots), and audits sessions — the engine `frontend` and Studio consume.
Includes Flow Studio (`studio/`) and `exactus/actions` recipe runner for
chained tool calls (JSON/TOML recipes with named output references).

## 9. `visual_cause` — causal visual-diff gate

Renders page/stylesheet targets at configured viewports through
`exactus/packages/visual_cause` (Playwright + Pillow), performs
counterfactual CSS interventions (remove/restore rules, declarations, value
subexpressions), classifies every changed element with ExtendedSelector
queries, assigns per-finding verdict levels, and writes the standard report
bundle. Exit `1` when any finding meets the failure policy. Named
`[[tool.exactus.visual_cause.targets]]` or ad-hoc `--url`/`--html`/`--css-a`/
`--css-b` A/B modes; `scene_description` can enrich reports with human-readable
semantic change descriptions.

## 10. `performance` — step-trace analysis

Scans `EXACTUS_RESULTS` for `steps.txt` traces (written by
`exactus/packages/steps` across all tools), builds an immutable performance
model, prints per-run bottleneck summaries, and exports an interactive
dashboard under `EXACTUS_RESULTS/PERFORMANCE` (`--no-serve` in pipelines).

## 11. `self_test` — executable self-diagnostic

Hidden flag (`--build-self-test` builds only): generates a minimal fixture
project, probes every reachable tool twice (system `PATH` first, bundled
toolchain fallback), then runs the full `unified` pipeline and requires every
report fresh, PASS and issue-free.

## 12. Utility commands

| Command | Behavior |
|---|---|
| `exactus --external` | Lists the bundled offline toolchain (OS payloads, Python and Node packages with manifest versions); `exactus --external TOOL` materializes and dispatches one component through the partition launcher. |
| `exactus --list-tools` / `--list-pipelines` | Catalogs executable tools and pipeline presets (`self`, `check`/`unified`, `all-fast`/`fast`). |
| `--show-config` | Prints every resolved option with the configuration layer that set it, then exits. |

## 13. Transforming/supporting packages (`exactus/packages/`)

| Package | Role |
|---|---|
| `source_merger` | Conflict-aware three-way source reconciliation for Python/JS/HTML/CSS — tracked identity matching, expression-level merges, import-header isolation, literal wrap preservation; used by `lints` to merge tool proposals with concurrent user edits. |
| `shebang_update` | Rewrites absolute `.venv` shebangs to the current project interpreter after a move/rename; relative shebangs and non-shebang files untouched. |
| `rename_project` | Renames the project root, name-bearing files/folders, and every in-text occurrence restyled to its writing convention (lower/UPPER/snake/kebab/camel/title); deepest-first ordering, binary files and excluded dirs untouched, reviewable plan; optional GitHub repo rename. |
| `watch` | Recursive project-local filesystem watcher mirroring source changes into a destination tree; `mirror-deletes` pruning with rsync `--delete-excluded` semantics; include-list overrides; activity records always kept. |
| `todo_sync` | Dependency-free TODO.md synchronizer: normalized task headers `**ID** **Priority** **Category** — Description`, `--normalize` migration, `--check` validation, managed progress dashboard; never infers completion. |
| `patcher` | Builds deterministic executable `.pyz` filesystem deltas between directory/ZIP/pyz sources and applies them transactionally — the offline-bundle update mechanism. |
| `package` | Release pipeline: `build` (zipapp + `build/` dist + `TREE.txt`), `bundle` (offline per-platform partitioned bundles), `package` (timestamped `artifacts/packages/<ts>/` zip + README). |
| `zip_components` | Packs tools/packages into `.zip` archives preserving repository-relative paths for `unzip -o` restore. |
| `tree` | Renders `TREE.txt`-style listings of directories/zip/globs with sizes and dates. |
| `inventory` (inside `package`) | Shared project-tree filter: prunes dotfiles, all-caps dirs, `build/`, `*.egg-info`, `__pycache__`, `exec/`, `artifacts/`, and readable zip archives. |
| `meaningful` | Semantic analyzer scoring how strongly each Python file warrants dedicated tests — feeds the coverage `coverage-meaningful` gate. |
| `model` | Dependency-free structural SQLite layer (schema/expression/statement ASTs, single compiler/execution boundary) used by run registry and stores. |
| `steps` | Timestamped `steps.txt` tracing (`timestamp +elapsed step`, depth levels) shared by all packages; `[tool.steps] write = false` disables. |
| `markdown` | Generic report engine: normalized `result.json` → `result.md` via sandboxed Jinja2 + declarative mapping pipeline (`resolve → where → sort → unique → slice → each → flatten → pick/omit → join → template`). |
| `guard` | Process-tree supervisor: starts commands, records recursive descendants, preserves exit codes, cleans descendants after exit. |
| `http_process` | Starts processes, discovers owned TCP listeners (loopback/wildcard/specific, IPv4/IPv6), waits for HTTP endpoints; powers `--entrypoint`/`--server`. |
| `pmanager` | Typed process manager: specification graph, detached cross-platform workers, lifecycle hooks, broadcasts. |
| `project_python` | Re-executes scripts under the project `.venv`; spawn-worker safe. |
| `server` | Loopback server lifecycle for shortcuts: `/_exactus_ping` readiness probe, server adoption, diagnostics parsing, and verified `replace_listener` port takeover (graceful interrupt → escalate only for the verified owner). |
| `screenshot` | Page capture with arbitrarily nested overflow fully exposed + perceptual similarity scoring for golden comparisons. |
| `browser` | Normalizes browser lifecycle events across Playwright Chromium and native Chrome/Chromium subprocesses. |
| `extended_selector` | Dependency-free DOM/visual query engine (CSS + predicates, boolean algebra, geometry, viewport, Shadow DOM, pseudo-elements) plus formula-style editor — powers visual_cause classification and Studio. |
| `widgets/*` | Self-rendering browser widgets: `widget_clock` (seven-segment/matrix timecode), `widget_console` (dev-console-style log viewer), `widget_selector` (structured selector editor), `widget_styles` (shared `--ws-` token kit: PRIMARY→BASE→CATALOG→alias tiers, light/dark/forced-colors themes). |
| `actions/*` | Browser action editors: `action_pointer` (11 pointer/touch operations), `action_rest` (HTTP/WebSocket request studio), `action_javascript` (sandboxed snippet runner). |
| `scene_description` | Semantic scene-graph capture and deterministic A/B scene differ; enriches visual_cause reports with human-readable change descriptions. |
| `argument_parser` | `ExactusArgumentParser`: folds `-`/`_` in long options so `--foo-bar` == `--foo_bar` everywhere. |
| `completion` | Grammar-aware shell completion engine: catalog + hidden `__complete` wire protocol + deterministic providers + per-shell generators + user-level install. |
| `exactus_mcp` | Loopback Uvicorn + ngrok MCP service exposing an authenticated, read-only-forced report-tool surface at `/mcp` with a public status page. |
| `zstd_portable` | Lazy-extracting portable `zstd` binaries per platform for bundle pack (de)compression. |
| `bundle` | Offline per-platform toolchain bundles (`linux/glibc|musl`, `macos`, `windows` × arch): content-addressed packs, lazy dependency-aware materialization, freshness checks — supplies ruff, basedpyright, pyrefly, pytest, coverage, eslint, tsc, stylelint, htmlhint, prettier, node, playwright/chromium, jinja2, pillow, PyQt6 when the host lacks them. |
| `all_lints` | External-linter discovery/execution/diagnostic normalization + Ruff stabilization (see §2.2). |
| `performance` (package) | `steps.txt` → immutable performance model + interactive profiler consumed by the `performance` tool. |

## 14. Pipelines and reporting

- `self` — lints, then coverage-tests/docs/kwargs-typehints/readme in parallel.
- `check`/`unified` (default) — lints first, then every other tool in parallel,
  `readme` last, `performance` dashboard export after.
- `all-fast`/`fast` — same tools, lints read-only, clears `EXACTUS_RESULTS/`.
- Every tool emits the normalized envelope (`tool`/`run`/`invocation`/
  `environment`/`gate`/`artifacts`) with crash/cancel stamping; reports compare
  against the previous run (added/resolved/unchanged findings, per-source/
  category/rule deltas, numeric subsection metrics).
- Configuration: `[tool.exactus]` in `pyproject.toml` discovered upward with
  `root = true`, layered precedence CLI > pipeline-tool > tool > common >
  pipeline preset > defaults; `--config`/`--no-config`/`--show-config`.
- Global filters: repeatable `--include`/`--exclude` globs forwarded to every
  tool that accepts them; per-finding `--context-lines N` source excerpts.

## 15. What is never mutated

- Audit-only invocations (`--no-fix`, `--dry`, `--dry-run`, `--simple`,
  `--read-only`) disable every write phase.
- Type-hint findings in `kwargs-typehints` are report-only.
- `docs`, `coverage-tests`, `frontend`, `record`, `visual_cause`,
  `performance`, `self_test`, `completion`, `external`, `exactus_mcp` never
  edit project source (they write only inside `EXACTUS_RESULTS/` or their own
  state dirs).
- All healing is reparse-validated; ambiguous, unparseable, or
  behavior-changing candidates are reported as findings, never written.
