window.__REPORT_DATA__ = JSON.parse(`{
  "title": "Performance Exactus",
  "status": "PASS",
  "tool": "performance",
  "summary": {
    "runs": 6,
    "findings": 0,
    "severity": {
      "error": 0,
      "warning": 0,
      "info": 0
    }
  },
  "analyzer": "performance",
  "comparison": {
    "available": true,
    "previous_generated_at": "2026-11-06T08:34:30.589419+00:00",
    "previous_run_id": "72a51833d28f490ebca8d4fbd15ef665:performance",
    "previous_status": "PASS",
    "previous_duration_seconds": 1.032,
    "current_total": 0,
    "previous_total": 0,
    "delta": 0,
    "added_count": 0,
    "resolved_count": 0,
    "unchanged_count": 0,
    "added": [],
    "resolved": [],
    "finding_details_available": true,
    "subsections": [],
    "categories": []
  },
  "duration_seconds": 1.792,
  "extension": {
    "output": "/Users/joaolopes/Exactus/exactus/tests/standalone/project/EXACTUS_RESULTS/PERFORMANCE",
    "serve": false,
    "gap_threshold": 0.25,
    "repetition_threshold": 10,
    "runs": [
      {
        "tool": "coverage_tests",
        "duration": 6.846,
        "events": 66,
        "events_per_second": 9.640666082383873,
        "largest_gap": 1.5000000000000004,
        "silent": 6.121,
        "actors": 22,
        "threads": 3
      },
      {
        "tool": "docs",
        "duration": 0.961,
        "events": 18,
        "events_per_second": 18.730489073881373,
        "largest_gap": 0.887,
        "silent": 0.887,
        "actors": 4,
        "threads": 1
      },
      {
        "tool": "kwargs_typehints",
        "duration": 2.389,
        "events": 31,
        "events_per_second": 12.976140644621182,
        "largest_gap": 1.1789999999999998,
        "silent": 2.216,
        "actors": 7,
        "threads": 4
      },
      {
        "tool": "lints",
        "duration": 12.063,
        "events": 582,
        "events_per_second": 48.246704799801044,
        "largest_gap": 1.0629999999999997,
        "silent": 6.723000000000001,
        "actors": 28,
        "threads": 40
      },
      {
        "tool": "performance",
        "duration": 0.001,
        "events": 2,
        "events_per_second": 2000.0,
        "largest_gap": 0.0,
        "silent": 0,
        "actors": 1,
        "threads": 1
      },
      {
        "tool": "readme",
        "duration": 1.025,
        "events": 19,
        "events_per_second": 18.53658536585366,
        "largest_gap": 1.0030000000000001,
        "silent": 1.0030000000000001,
        "actors": 6,
        "threads": 1
      }
    ]
  },
  "findings": [],
  "fingerprint": {
    "commit": "0b13f897cdb89da78ad46e38c0a467b72e64d841",
    "tree": "8e287dc8aacca6315d4e676c8edc4b7246a7233c",
    "dirty": true,
    "python": "3.13.9",
    "ruff": "ruff 0.12.0",
    "basedpyright": "basedpyright 1.40.2"
  },
  "generated_at": "2026-11-06T08:51:05.296480+00:00",
  "generated_at_human": "06 November 2026, 08:51:05 UTC",
  "local_links": {
    "/Users/joaolopes/Exactus/exactus/tests/standalone/project/EXACTUS_RESULTS/PERFORMANCE": ".",
    "../..": "../..",
    "../../..": "../../..",
    "result.md": "result.md",
    "result.json": "result.json",
    "/Users/joaolopes/Exactus/exactus/tests/standalone/project": "../..",
    "/Users/joaolopes/Exactus/exactus/tests/standalone/project/EXACTUS_RESULTS": ".."
  },
  "markdown": "# Performance Exactus\\n\\n**Run time:** 06 November 2026, 08:51:05 UTC\\n\\n## Change since previous report\\n\\nPrevious run completed in **1.032s**.\\n\\n| Findings | Current | Previous | Delta | Added | Resolved | Unchanged |\\n|---|---:|---:|---:|---:|---:|---:|\\n| Overall | 0 | 0 | 0 | 0 | 0 | 0 |\\n",
  "passed": true,
  "previous_duration_seconds": 1.032,
  "project_href": "../../..",
  "project_root": "/Users/joaolopes/Exactus/exactus/tests/standalone/project",
  "report_bundle": {
    "markdown": "result.md",
    "json": "result.json",
    "web": "result_web"
  },
  "resume": "6 runs profiled — slowest lints 12.1s",
  "run_at": "2026-11-06T08:51:05.296480+00:00",
  "run_at_human": "06 November 2026, 08:51:05 UTC",
  "schema": "project-exactus-report/v1",
  "scope": {
    "include": [
      "/Users/joaolopes/Exactus/exactus/tests/standalone/project/EXACTUS_RESULTS"
    ],
    "exclude": []
  },
  "sections": [
    {
      "level": 1,
      "title": "Performance Exactus"
    },
    {
      "level": 2,
      "title": "Change since previous report"
    }
  ],
  "web": {
    "index": "index.html",
    "css": "report.css",
    "javascript": "report.js",
    "data": "data.json"
  }
}`);
