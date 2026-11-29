import base64
import html
import json
import os
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = "https://sanrio-fan.site/wp-json/wp/v2"
SLUG = "soap-studio-sanrio-rotating-flower-clicker"
TITLE = "Soap Studioのサンリオ回転フラワー｜通常8種とシークレット2種"
DESCRIPTION = "Soap Studioのサンリオ「Rotating Flower Clicker」を画像5枚で紹介。通常8種とシークレット2種、回る花やキーキャップの仕掛け、2026年12月の発売予定をまとめました。"
ASSETS = {
    "lineup": ("Soap Studioのサンリオ回転フラワー通常8種とシークレット2種の一覧", "通常8種とシークレット2種のラインアップ"),
    "features": ("回転する花、クリック音、キーキャップ、バッグチャーム、顔パーツの付け替えの案内", "回転フラワーの5つの仕掛け"),
    "usahana": ("カラフルな花びらと青い鉢を組み合わせたウサハナ", "カラフルな花びらが目を引くウサハナ"),
    "secret-kitty": ("濃いピンクの花びらのシークレット版ハローキティ、表記は1/96", "シークレット1のハローキティ"),
    "secret-kuromi": ("白とグレーの花びらのシークレット版クロミ、表記は1/96", "シークレット2のクロミ"),
}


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


def main():
    folder = Path(__file__).parent
    content = (folder / "article.html").read_text()
    originals = {name: (folder / f"{name}.jpg").read_bytes() for name in ASSETS}
    if any(content.count(f"<!-- {name} -->") != 1 for name in ASSETS):
        raise RuntimeError("Article image placeholders are missing or duplicated")

    posts = api("/posts?" + urlencode({"slug": SLUG, "context": "edit", "status": "draft,publish,pending,private,future"}))
    if posts:
        post = posts[0]
        if post["status"] == "publish":
            print("ALREADY PUBLISHED", post["link"])
            return
        if post["status"] != "draft" or post["title"]["raw"] != TITLE:
            raise RuntimeError("Existing post requires review")
    else:
        post = api("/posts", {"slug": SLUG, "title": TITLE, "status": "draft"})
    post_id = post["id"]
    if post["slug"] != SLUG:
        raise RuntimeError("Unexpected WordPress slug")

    image_ids = []
    image_urls = []
    existing = api("/media?" + urlencode({"parent": post_id, "context": "edit", "per_page": 50}))
    for name, (alt, caption) in ASSETS.items():
        asset_slug = f"soap-studio-sanrio-flower-{name}"
        file = next((item for item in existing if item["slug"] == asset_slug), None)
        if file is None:
            file = api(f"/media?post={post_id}", binary=originals[name], headers={
                "Content-Type": "image/jpeg",
                "Content-Disposition": f'attachment; filename="{asset_slug}.jpg"',
            })
        credit = f"{caption}｜画像出典：Soap Studio公式Instagram（@soapstudiohk）"
        api(f"/media/{file['id']}", {"alt_text": alt, "caption": credit})
        image_ids.append(file["id"])
        image_urls.append(file["source_url"])
        content = content.replace(
            f"<!-- {name} -->",
            f'<figure class="wp-block-image size-large"><img src="{html.escape(file["source_url"])}" '
            f'alt="{html.escape(alt)}"><figcaption>{html.escape(credit)}</figcaption></figure>',
        )
    draft = api(f"/posts/{post_id}", {"content": content, "excerpt": DESCRIPTION, "featured_media": image_ids[0]})
    if any(html.escape(url) not in draft["content"]["raw"] for url in image_urls):
        raise RuntimeError("Draft verification failed")
    published = api(f"/posts/{post_id}", {"status": "publish"})
    if published["status"] != "publish":
        raise RuntimeError("Publication failed")
    print("PUBLISHED", published["id"], published["link"], "IMAGE_IDS", image_ids)


if __name__ == "__main__":
    main()
