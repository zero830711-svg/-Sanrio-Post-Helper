<?php
declare(strict_types=1);

define('SPH_NEWS_TEST', true);
require __DIR__.'/../server/lolipop/news.php';

$now = time();
$candidates = [];
foreach (['crux', 'crux_character'] as $kind) {
    $feed = news_retail_sources()[$kind]['feed'];
    $candidates += news_crux_candidates(news_fetch($feed), $now);
}

$items = [];
$details = [];
foreach ($candidates as $url => $date) {
    $item = news_retail_detail(news_fetch($url), $url);
    $item['date'] = $date;
    $details[$url] = $item;
    unset($item['images']);
    $items[] = $item;
}

// Verify that a previously published product still yields actual catalog images.
$example = 'https://crux.jp/character/post-12246/';
$item = news_retail_detail(news_fetch($example), $example);
if (!$item['images']) {
    throw new RuntimeException('No product photos in the official CRUX example');
}
$details[$example] = $item;

$body = json_encode(['items'=>$items,'details'=>$details], JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
$path = __DIR__.'/../server/lolipop/.crux-news-feed.json';
if (file_put_contents($path, $body, LOCK_EX) === false) {
    throw new RuntimeException('CRUX official feed could not be saved');
}

echo count($items).' current CRUX candidates; '.count($item['images'])." archived product photos.\n";
