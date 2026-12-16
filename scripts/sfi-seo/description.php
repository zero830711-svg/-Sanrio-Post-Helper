<?php
// Only populate missing SEOPress fields on initial public release. Never backfill on reads.
if (!defined('ABSPATH') || !defined('SFI_SEO_RELEASE')) return;
final class SFI_Description {
    static function plain($v) {
        $v=wp_strip_all_tags((string)$v,true);
        return trim(preg_replace('/[\s\p{Z}]+/u',' ',html_entity_decode($v,ENT_QUOTES|ENT_HTML5,'UTF-8')));
    }
    static function valid($text) {
        $n=preg_match_all('/./us',$text);
        return $n>=80 && $n<=120 && preg_match('/[ぁ-んァ-ヶ一-龯]/u',$text) &&
            !preg_match('/(?:https?:|%%|\.{3}|…|[<>]|[{}]|\[[\w\/]|アフィリエイト|広告を含|在庫あり|予約受付中|販売中|カートに|こちらから)/iu',$text);
    }
    static function candidate($p) {
        $title=self::plain($p->post_title);
        if (!preg_match('/[ぁ-んァ-ヶ一-龯]/u',$title) || strpos($title,'英語版')!==false) return '';
        $summary=self::plain($p->post_excerpt);
        if ($p->post_type==='page') {
            // Existing product-detail-pilot.py emits the title followed by dimensions/material facts.
            if (!preg_match('/^product-[a-f0-9]{16}$/D',$p->post_name) ||
                !preg_match('/^(.+)｜サイズ・素材・購入先$/uD',$title,$m) ||
                strpos($summary,$m[1].'。')!==0 ||
                !preg_match('/サイズ：.+(?:cm|mm|㎝)/iu',$summary) || strpos($summary,'素材・材質：')===false) return '';
            if (self::valid($summary)) return $summary;
            foreach (['。購入前に、お手持ちの品と大きさを比べてみてください。','。寸法をお手持ちの品と比較できます。'] as $tail) {
                $test=rtrim($summary,' ').$tail;
                if (self::valid($test) && !preg_match('/[。・：、,\/]$/u',$summary)) return $test;
            }
            return '';
        }
        if ($p->post_type!=='post') return '';
        // Reuse sensible existing excerpts verbatim. Otherwise combine only complete sentences.
        if (self::valid($summary)) return $summary;
        if (preg_match_all('/./us',$summary)>120) return ''; // Long editorial excerpt: leave to its writer.
        $pieces=[];$text='';
        if (strlen($p->post_content)>524288) return '';
        preg_match_all('~<p(?:\s[^>]*)?>(.*?)</p>~is',$p->post_content,$m);
        foreach (array_merge([$summary],array_slice($m[1],0,8)) as $block) {
            if (preg_match('~<(?:script|style|a|img|input|form)\b~i',$block)) continue;
            foreach (preg_split('/(?<=[。！？])/u',self::plain($block)) as $line) {
                $line=trim($line);
                if (!$line || !preg_match('/[。！？]$/u',$line) || in_array($line,$pieces,true) ||
                    preg_match('/(?:広告|アフィリエイト|Amazon|楽天市場|購入する|リンク|タップ|クリック|在庫|受付中|[＃#]|^PR)/iu',$line)) continue;
                if (preg_match_all('/./us',$text.$line)>120) continue;
                $pieces[]=$line;$text.=$line;
                if (self::valid($text)) return $text;
                $lead=preg_split('/[｜|]/u',$title)[0];
                if ($lead!=='' && strpos($text,$lead)===false && self::valid($lead.'。'.$text)) return $lead.'。'.$text;
            }
        }
        return '';
    }
    static function first_publish($id,$p,$update,$before) {
        if (!defined('SEOPRESS_VERSION') || !SFI_SEO_META || ($before && $before->post_status==='publish') ||
            $p->post_status!=='publish' || $p->post_password || !in_array($p->post_type,['post','page'],true) ||
            wp_is_post_revision($id) || wp_is_post_autosave($id) || !is_post_publicly_viewable($p) ||
            get_post_meta($id,'_seopress_robots_index',true) ||
            metadata_exists('post',$id,'_seopress_titles_desc') || strpos((string)get_permalink($id),'https://sanrio-fan.site/en/')===0) return;
        $v=self::candidate($p);
        if (!$v) return;
        // The only permitted predecessor is an absent field. Store that baseline before attempting an exclusive insert.
        $snapshot=['before'=>'absent','created_at'=>time(),'sha256'=>hash('sha256',$v)];
        if (!add_post_meta($id,'_sfi_description_baseline',$snapshot,true)) return;
        if (!add_post_meta($id,'_seopress_titles_desc',wp_slash($v),true)) {
            delete_post_meta($id,'_sfi_description_baseline',$snapshot);
        }
    }
}
add_action('wp_after_insert_post',['SFI_Description','first_publish'],100,4);
