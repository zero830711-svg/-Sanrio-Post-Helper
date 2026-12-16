<?php
/**
 * Limit transformations to exact duplicate head output observed on this site.
 * Never edit post data, robots, social, media, schema or other wp_head output.
 */
if (!defined('ABSPATH') || !function_exists('sfi_seo_enabled')) return;

final class SFI_Cocoon_Dedup {
    private static $level = 0;

    public static function begin() {
        if (self::$level || is_admin() || is_feed() || is_preview() || is_search() ||
            is_404() || is_attachment() || !sfi_seo_enabled('cocoon')) return;
        if (ob_start()) self::$level = ob_get_level();
    }
    public static function early() {
        if (!self::$level || ob_get_level()!==self::$level ||
            !function_exists('generate_canonical_url') || !function_exists('get_meta_description_text')) return;
        $s=(string)ob_get_contents();
        if (preg_match_all('~<link rel="canonical" href="([^"<>]+)"\s*/?>~',$s,$m)===1 &&
            strpos($m[1][0],'https://sanrio-fan.site/')===0 &&
            self::value($m[1][0])===self::value((string)generate_canonical_url())) {
            remove_action('wp_head','generate_canonical_tag',10);
        }
        if (preg_match_all('~<meta name="description" content="([^"<>]+)"\s*/?>~',$s,$m)===1) {
            $a=self::value($m[1][0]);$b=self::value((string)get_meta_description_text());
            if ($a!=='' && ($a===$b || (preg_match_all('/./us',$a)>=80 && !preg_match('/(?:…|\.{3})$/u',$a)))) {
                remove_action('wp_head','generate_meta_description_tag',10);
            }
        }
    }
    public static function finish() {
        if (!self::$level) return;
        $ours=(ob_get_level()===self::$level && (ob_get_status()['name']??'')==='default output handler');
        if ($ours) {
            $head=ob_get_clean();
            if (strlen($head)>2097152 || stripos($head,'</head')!==false || stripos($head,'<body')!==false) {
                echo $head; return;
            }
            echo self::clean($head);
        }
        self::$level=0;
    }

    private static function value($encoded) {
        return trim(html_entity_decode($encoded, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }

    private static function same_path($a,$b) {
        // Normalize only UTF-8 percent sequences. Never decode path delimiters (%2F,%3F...).
        $normalize=static function($s) {
            return preg_replace_callback('/(?:%[89A-F][0-9A-F])+/i',static function($m){
                $bytes=rawurldecode($m[0]);
                return preg_match('//u',$bytes)===1 ? $bytes : $m[0];
            }, self::value($s));
        };
        return $normalize($a)===$normalize($b);
    }

    public static function clean($head) {
        // Exact Cocoon comments plus the known SEOPress markup; don't guess on a third variant.
        $k = '~(<!-- Cocoon canonical -->\s*)?<link rel="canonical" href="([^"<>]+)"\s*/?>~';
        if (preg_match_all($k, $head, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) === 2 &&
            $m[0][1][0] === '' && $m[1][1][0] !== '' &&
            strpos(self::value($m[0][2][0]), 'https://sanrio-fan.site/') === 0 &&
            self::same_path($m[0][2][0],$m[1][2][0])) {
            $head = substr_replace($head, '', $m[1][0][1], strlen($m[1][0][0]));
        }
        $k = '~(<!-- Cocoon meta description -->\s*)?<meta name="description" content="([^"<>]+)"\s*/?>~';
        if (preg_match_all($k, $head, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE) !== 2 ||
            $m[0][1][0] !== '' || $m[1][1][0] === '') return $head;
        $a = self::value($m[0][2][0]);
        $b = self::value($m[1][2][0]);
        if ($a === '' || $b === '') return $head;
        $len = static function ($s) { return preg_match_all('/./us', $s); };
        $cut = preg_match('/(?:…|\.{3})$/u', $a);
        if ($a === $b || (!$cut && ($len($a) >= 80 || $len($a) >= $len($b)))) {
            $drop = 1;
        } elseif ($cut && !preg_match('/(?:…|\.{3})$/u', $b) &&
            $len($b) > $len($a) && $len($b) <= 180 &&
            (strpos($b, preg_replace('/(?:…|\.{3})$/u', '', $a)) === 0 ||
             strpos($a, '非公式ファンサイト・アフィリエイト広告を含みます。') === 0)) {
            $drop = 0; // Preserve the full version over a truncated or boilerplate excerpt.
        } else {
            return $head; // Ambiguous descriptions require editorial review.
        }
        return substr_replace($head, '', $m[$drop][0][1], strlen($m[$drop][0][0]));
    }
}
add_action('wp_head', ['SFI_Cocoon_Dedup', 'begin'], -1000);
add_action('wp_head', ['SFI_Cocoon_Dedup', 'early'], 9);
add_action('wp_head', ['SFI_Cocoon_Dedup', 'finish'], PHP_INT_MAX);
