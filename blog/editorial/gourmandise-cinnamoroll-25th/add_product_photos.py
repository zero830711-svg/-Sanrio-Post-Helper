import base64
import html
import json
import os
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = "https://sanrio-fan.site/wp-json/wp/v2"
SLUG = "gourmandise-cinnamoroll-25th-goods"
ASSETS = {'desk-mat': ('シナモロール25周年デスクマット全5柄', '虹や濃紺の総柄など、デスクマット全5柄'), 'mouse-pad': ('縦型と横型のシナモロール25周年マウスパッド全5柄', 'シナモロール25周年のマウスパッド全5柄'), 'ic-card-case': ('虹、総柄、王冠などシナモロールのICカードケース全5柄', 'ICカードケース全5柄'), 'card-wallet': ('スマホの背面に装着した例とシナモロールのMagSafe対応カードウォレット全5柄', 'MagSafe対応カードウォレット全5柄と装着例'), 'wireless-battery': ('シナモロールのMagSafe対応ワイヤレスリチウム充電器5000mAh全5柄', 'MagSafe対応ワイヤレス充電器5000mAh全5柄'), 'usb-c-battery': ('スマホに直挿しした例とUSB Type-Cコネクタ付き4000mAh充電器全5柄', 'USB Type-Cコネクタ付き充電器4000mAh全5柄'), 'ac-adapter': ('シナモロール25周年のUSB Type-C ACアダプタ全5柄', 'USB Type-C ACアダプタ全5柄'), 'stickers': ('王冠をかぶったシナモロールのステッカーとスマホケースへの使用例', 'モバイルステッカーの絵柄とスマホでの使用例'), 'multi-ring': ('シナモロールのマルチリングプラス2柄とスマホへの装着例', 'マルチリングプラス全2柄と装着例'), 'coil-strap': ('ブルーとオーロラ調のシナモロールのマルチコイルストラップ2種', 'マルチコイルストラップ全2種')}

def api(path, data=None, binary=None, headers=None):
    user = os.environ["SANRIO_WP_USER"]
    password = os.environ["SANRIO_WP_APP_PASSWORD"]
    if not user or not password:
        raise RuntimeError("WordPress credentials are missing")
    auth = base64.b64encode(f"{user}:{password}".encode()).decode()
    request_headers = {"Authorization": f"Basic {auth}", "User-Agent": "SanrioEditorialPublisher/1.0"}
    body = binary
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode()
        request_headers["Content-Type"] = "application/json"
    request_headers.update(headers or {})
    with urlopen(Request(ROOT + path, data=body, headers=request_headers), timeout=60) as response:
        return json.load(response)


GROUPS = {
    "スマホ周りに｜カードケース・3種類の充電用品": ("desk-mat", "mouse-pad"),
    "シールやストラップでスマホをアレンジ": (
        "ic-card-case", "card-wallet", "wireless-battery", "usb-c-battery", "ac-adapter",
    ),
    "発売予定と購入先": ("stickers", "multi-ring", "coil-strap"),
}


def main():
    posts = api("/posts?" + urlencode({"slug": SLUG, "context": "edit", "status": "publish"}))
    if len(posts) != 1 or posts[0]["id"] != 8903:
        raise RuntimeError("Expected the published Cinnamoroll article")
    post = posts[0]
    path = f"/posts/{post['id']}"
    raw = post["content"]["raw"]
    marker = 'data-photo-set="gourmandise-cinnamoroll-25th"'
    if marker in raw:
        print("Photos already published", post["link"])
        return
    if any(raw.count(f"<h2>{heading}</h2>") != 1 for heading in GROUPS):
        raise RuntimeError("Article headings changed")

    folder = Path(__file__).parent
    originals = {name: (folder / f"{name}.jpg").read_bytes() for name in ASSETS}
    existing = api("/media?" + urlencode({"parent": post["id"], "context": "edit", "per_page": 50}))
    figures = {}
    urls = []
    for name, (alt, caption) in ASSETS.items():
        slug = f"gourmandise-cinnamoroll-25th-{name}"
        asset = next((item for item in existing if item["slug"] == slug), None)
        if asset is None:
            asset = api(f"/media?post={post['id']}", binary=originals[name], headers={
                "Content-Type": "image/jpeg",
                "Content-Disposition": f'attachment; filename="{slug}.jpg"',
            })
        credit = f"{caption}｜画像出典：グルマンディーズの商品画像（提供画像）"
        api(f"/media/{asset['id']}", {"alt_text": alt, "caption": credit})
        url = html.escape(asset["source_url"], quote=True)
        urls.append(url)
        figures[name] = (
            f'<figure class="wp-block-image size-large"><img src="{url}" alt="{html.escape(alt)}" loading="lazy">'
            f'<figcaption>{html.escape(credit)}</figcaption></figure>'
        )

    content = raw
    for heading, names in GROUPS.items():
        anchor = f"<h2>{heading}</h2>"
        gallery = "\n".join(figures[name] for name in names)
        content = content.replace(anchor, f"<div {marker}>\n{gallery}\n</div>\n{anchor}", 1)
    latest = api(path + "?context=edit")
    if latest["content"]["raw"] != raw:
        raise RuntimeError("Article changed during image upload")
    updated = api(path, {"content": content})
    if updated["status"] != "publish" or any(url not in updated["content"]["raw"] for url in urls):
        raise RuntimeError("Photo update verification failed")
    print("UPDATED", updated["link"])


if __name__ == "__main__":
    main()
