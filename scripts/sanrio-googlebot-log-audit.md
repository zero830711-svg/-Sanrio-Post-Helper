# Sanrio Googlebot server-log evidence

No SEO settings, WordPress content, cron, robots or sitemap changes are required. The Search Console URL Inspection API returns Google-reported index and last-crawl state, **not** full origin access logs. The Google Search Console Crawl Stats report's *Discovery* and *Refresh* categories are authoritative for Google's own classification; the access-log tool can show first observed request in the log window (not actual first discovery) and compare publication-age cohorts. Never infer index registration based on an HTTP 200 crawl or an IndexNow 202 response.

## Access source

[Lolipop's official instructions](https://lolipop.jp/manual/user/access-log/) explain manual per-domain raw log downloads under サーバーの管理・設定 → アクセスログ. The [server plan spec](https://lolipop.jp/service/server-spec/) says HTTP logs retained for 1–3 months, with per-domain logs and no Analog analyzer on High Speed/Enterprise. The raw-log download mechanism is not documented as an FTPS directory. Use the initial merge / manual dispatch `Sanrio Googlebot access-log availability (read only)` GitHub workflow first. It lists only root metadata and bounded likely log directories and reports counts, **never filenames, contents or credentials**. A candidate does not confirm it is a valid dedicated domain log; if no candidate is exposed, obtain a raw per-domain export from the owner console. Do not automate a login by copying browser cookies or changing FTP/SSH settings. Do not print or upload raw logs to public GitHub Actions/artifacts.

## Analyze a dedicated domain export

Place only this site's non-overlapping chronological daily Apache combined log files on an authorized private computer. One manual private upload from the owner suffices for the first 7–30 day evaluation. Files may be gzip compressed. Example:

```sh
python3 scripts/sanrio_googlebot_log_audit.py \
  --domain-log /private/export/2026-12-29.log.gz \
  --domain-log /private/export/2026-12-30.log.gz \
  --from-date 2026-12-29 --through-date 2026-12-30 \
  --output /private/aggregate-2026-12-30.json
```

This analyzer matches the Search Googlebot user agent and Google's current official [common crawler IP list](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests). Google-InspectionTool and image/video/news, ads, and other crawler user agents are excluded from Search Googlebot page evidence. Private/platform paths, query URLs, XML, robots and assets have separate counts. Current IP list may have changed since a historical request, and logs may miss CDN/cache visits. Empty/unparseable windows or failed network access are not zero traffic. Public WordPress post metadata is read only via REST with bounded pages; incomplete catalog is annotated. URL path is used in memory for exact cohort association; output has only counts, by-day, HTTP status, publication age, and catalog count. Do not sum per-age unique counts (a post can move between age buckets over the observation window). It is not a replacement for monitoring overall index registration.

Future scheduled integration is conditional on confirmed provider log source. If FTPS logs are not exposed, do not invent a path or enable a new logging plugin without separate review; WordPress logging alone may miss static files/full-page caches and is not the same as raw access logs.
