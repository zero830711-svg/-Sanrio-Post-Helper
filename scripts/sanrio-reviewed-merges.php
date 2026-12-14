<?php
defined('ABSPATH') || exit;
add_action('template_redirect', static function () {
    if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true) || is_preview() || isset($_GET['preview'])) return;
    $path = rtrim(rawurldecode((string) wp_parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)), '/');
    $routes = [
        '/サンリオガシャポン10月新作｜実写版ミニチュアチ' => '/sanrio-gashapon-2026-10/',
        '/sanrio-gashapon-202610-4582770121940000' => '/sanrio-mini-folding-container-2/',
        '/sanrio-gashapon-202611-4582769769207000' => '/sanrio-yumemiru-angel-swing-2/',
    ];
    if (isset($routes[$path]) && wp_safe_redirect(home_url($routes[$path]), 301)) exit;
}, 0);
