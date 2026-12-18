<?php
// Report only public-source counts and states; never emit configuration or feed payloads.
try {
    $config = require $argv[1];
    $key = $config['sync_key'] ?? '';
    if (!$key) throw new RuntimeException();
    $request = static function (array $query) use ($key): array {
        $ch = curl_init('https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/news.php?'.http_build_query($query));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_FOLLOWLOCATION=>false, CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS, CURLOPT_TIMEOUT=>45, CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key]]);
        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $result = json_decode((string)$body, true);
        if ($code !== 200 || empty($result['ok']) || !is_array($result['items'] ?? null)) throw new RuntimeException();
        return $result;
    };
    $data = $request(['action'=>'list']);
    $counts = [];
    foreach ($data['items'] as $item) {
        if (empty($item['source']) || !empty($item['instagram'])) continue;
        $counts[$item['source']] = ($counts[$item['source']] ?? 0) + 1;
    }
    $statuses = $data['sourceStatuses'] ?? [];
    $available = array_filter($counts, static fn($n)=>$n>0);
    printf("Retrieved total: %d; sources with rows: %d; official: %d; PR TIMES: %d; other sources: %d\n",array_sum($counts),count($available),$counts['サンリオ公式']??0,$counts['PR TIMES']??0,array_sum($counts)-($counts['サンリオ公式']??0)-($counts['PR TIMES']??0));
    foreach ($statuses as $name=>$status) {
        if ($name==='Instagram') continue;
        printf("%s: %s, primary rows %d, matched rows %d\n",$name,$status['state']??'unknown',$counts[$name]??0,$status['count']??0);
    }
    $priority = ['リーメント','タカラトミーアーツ','バンダイ キャンディ','ガシャポン公式','サンキューマート','ティーズファクトリー','ケイカンパニー','フリュー'];
    $selected = array_values(array_filter($priority,static fn($name)=>in_array($statuses[$name]['state']??'', ['failed','partial'],true)));
    foreach (array_slice($selected,0,3) as $name) {
        try {
            $single = $request(['action'=>'list-source','source'=>$name]);
            printf("Individual retry %s: %s, %d rows\n",$name,$single['sourceStatuses'][$name]['state']??'unknown',count($single['items']));
        } catch (Throwable $e) { printf("Individual retry %s: unavailable\n",$name); }
    }
} catch (Throwable $e) {
    fwrite(STDERR,"Live source health check unavailable; private details withheld.\n");
    exit(1);
}
