<?php
/**
 * Exclude only SEOPress attachment maps from its secondary sitemap index
 * while its explicit "noindex attachments" flag remains enabled.
 * Do not alter page/post URLs, media files, image tags or static sitemap.xml.
 */
if (!defined('ABSPATH') || !function_exists('sfi_seo_enabled')) return;

function sfi_seo_filter_attachment_sitemap($xml) {
    if (!is_string($xml) || !sfi_seo_enabled('sitemap') ||
        strpos($xml, '<sitemapindex') === false || strpos($xml, '</sitemapindex>') === false ||
        strpos($xml, '<loc>https://sanrio-fan.site/post-sitemap1.xml</loc>') === false ||
        strpos($xml, '<loc>https://sanrio-fan.site/page-sitemap1.xml</loc>') === false) return $xml;
    $settings = get_option('seopress_titles_option_name', []);
    if (($settings['seopress_titles_attachments_noindex'] ?? null) !== '1') return $xml;
    $pattern = '~<sitemap>\s*<loc>https://sanrio-fan\.site/attachment-sitemap[1-9][0-9]*\.xml</loc>\s*(?:<lastmod>[^<>]+</lastmod>\s*)?</sitemap>~';
    $new = preg_replace($pattern, '', $xml);
    return is_string($new) ? $new : $xml;
}
add_filter('seopress_sitemaps_xml_index', 'sfi_seo_filter_attachment_sitemap', 99);
