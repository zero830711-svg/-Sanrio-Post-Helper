/* Private runner: combines existing content ranking with a structural-only
 * enumeration. The generation API later receives the enum, never the archive. */
const rating=require('../archive-score.js'),copy=require('../product-copy-style.js');
const {posts,items}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const rate=rating.build(posts),style=copy.build(posts);
process.stdout.write(JSON.stringify(items.map(x=>({rating:rate(x),topic:rating.features(x).cat,snsStyle:style(x)}))));
