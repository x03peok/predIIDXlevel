# Public data maintenance

The recipient guide is `data-guide.html`. Do not add it or the JSON endpoints
to navigation, the sitemap, or other public landing pages. The guide has a
`noindex,nofollow` directive; it is not an authenticated or private endpoint.
Commercial use and redistribution are prohibited. Do not add a permissive
open-data license to the generated data.

## Generation

A full run of `node generate_chart_pages.js` removes obsolete numeric detail
pages, generates the five static level difficulty pages at `difficulty/sp8.html`
through `difficulty/sp12.html`, and refreshes the sitemap. An `--ids` run only
updates the selected chart detail pages. After regenerating, check the complete
output with `node --test tests/catalog-integrity-regression.cjs` and
`node --test tests/difficulty-pages-regression.cjs`.

The `Site checks` GitHub Actions workflow runs on pull requests, pushes to
`main`, and manual dispatch. It checks the published catalog, CSV matching,
edition-specific browser storage, and legacy backup restoration. It does not
publish or modify repository files.

### Feature data (continuous SD model)

For split source folders, run `node import_dataset.js <source-directory>` with
`chart_registry.csv`, `chart_predictions.csv`, `official_csv_title_overrides.csv`,
`chart_elements_48_sd_only.csv`, and `stage_skills_long.csv`. Keep those files
outside the publication checkout. The import requires a registry entry for
every existing chart ID and does not use publication flags or pack metadata.
The override CSV supplies edition-specific aliases; blank cells preserve
previous aliases. The separate unverified-title list is not an import input.

Keep `chart_elements_*.csv` private and out of the publication checkout. These
source files are ignored by Git. Only generated display tags and clipped
correction vectors are published, never the source CSV, raw values, percentiles,
or unclipped SD values.

To update Feature data against the current chart bundle, run:

```sh
node generate_feature_data.js <private-chart-elements-csv>
node generate_chart_pages.js
```

`generate_feature_data.js` joins by chart ID, retaining current titles and
official CSV metadata. Display tags use the mean of all three gauges' amount
and available impact SD values, clipped AFTER averaging to [-4, 4] (method A).
Thresholds 1 / 2 / 3 produce plain / + / ++ tags. Prediction vectors use each
gauge's impact SD, falling back to amount when impact is absent, clipped
individually to [-4, 4]. Missing metrics stay null in the generated bundle;
they do not become artificial observed zeros or tags.

`feature-data.js` contains only clipped vectors, with explicit feature/gauge
ordering and a matching dataset ID in `data.js`. My Page and My Target load it;
external `data/v1` JSON retains tags only. Correction values are not displayed
but ARE publicly retrievable browser assets. Shared coefficients are fitted
against signed, gauge-specific vectors, then the SAME vectors are used for
prediction. Existing recommendation/daily selections are preserved.

For a complete dataset import, supply the metrics CSV in the source directory,
or run `node import_dataset.js <source-directory> <private-chart-elements-csv>`.
Once continuous data exists, importing without it is rejected before writes,
so an update cannot silently restore old display tags or stale corrections.
Bump BOTH data.js and feature-data.js cache keys after generation, including
chart.html before regenerating chart pages. Do not copy the private CSV to the
publication checkout.

For source folders containing `data.csv` and `stage_skills.csv`, run
`node import_dataset.js <source-directory>` first. This maps the source Pred
and Feature columns, parses only the explicit BPM field, preserves blank Pred
values, and replaces course stages for the supplied versions while retaining
other versions. Both CSV files are validated before either bundle is written.
Then bump the data bundle cache keys in the HTML templates and run the chart
page generator below. A full generation also updates the chart sitemap entries.

The official CSV import index is built on every record-page initialization from
the current bundle's `official_title`, optional `official_title_inf`,
`official_version`, and difficulty. Either title can match within the selected
platform's catalog. An import source without `official_title_inf` retains the
existing alternate title by chart ID; include the column to update or clear it.
`record-import-index.js` supplements only
legacy aliases; new charts do not require a separate manual index update. Aliases
for IDs absent from the current dataset are ignored, and same-name charts remain
version-specific when the title and difficulty are ambiguous.

Run `node generate_public_data.js` after changing `data.js`, or use
`node generate_chart_pages.js`, which also generates the JSON. Generation
validates all rows before writing output. All published Pred values are raw
values from `data.js`, not personalized values or approximations.

Enable the automatic commit hook once in each publication checkout:

```sh
git config core.hooksPath .githooks
```

The hook automatically generates and stages `data/v1` when `data.js` or a
generator is staged. It reads the staged `data.js`, so partially staged changes
are exported correctly. Node.js must be available on PATH. Do not bypass the
hook for data updates. Keep `.githooks/pre-commit` executable on Unix.

When editing via GitHub's web editor or another checkout without the hook,
generate and include the output before publishing. A hosting server does not
run the local generator automatically. Run `node generate_public_data.js --check`
to detect stale output, a damaged snapshot, or a mismatched manifest.

## Version policy

- `schemaVersion: 1` and `data/v1` describe the schema, not the Pred model version.
- IDs are existing chart IDs as strings. Never reuse a removed ID for a different chart.
- Dataset versions use the creation date in JST and the first 12 hexadecimal
  characters of SHA-256 of the canonical content. The manifest stores full hashes.
- Changes to chart data, feature definitions, or usage metadata create a new
  snapshot. Reordering input rows or feature tokens does not.
- Repeating generation preserves the initial timestamp. Reverting to an earlier
  dataset reuses its existing version. `manifest.latest` is authoritative.
- Preserve all files under `data/v1/versions`; never edit published snapshots.
- Keep the guide's feature table in sync with `featureDefinitions` in the generator.
- Breaking changes require a separate version path such as `data/v2`.

## Verification

```sh
node --test tests/public-data-regression.cjs
node generate_public_data.js --check
```

After publishing, verify the latest JSON and manifest via the public HTTPS URLs
and fetch the JSON in a browser page served from localhost to check CORS.
The guide includes the fetch example. A local CORS-enabled test server alone
cannot verify the actual production response headers.
