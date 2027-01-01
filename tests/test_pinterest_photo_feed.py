import copy,datetime as dt,hashlib,io,importlib.util,json,unittest
from pathlib import Path
from PIL import Image,ImageDraw
P=Path(__file__).resolve().parents[1]/'scripts/sanrio-pinterest-feed.py'
sp=importlib.util.spec_from_file_location('pin',P);pin=importlib.util.module_from_spec(sp);sp.loader.exec_module(pin)
NOW=dt.datetime(2027,1,1,9,tzinfo=pin.JST)
def sample_image(color):
    buf=io.BytesIO()
    im=Image.new('RGB',(850,760),color)
    d=ImageDraw.Draw(im);d.rectangle((30,30,820,730),outline='black',width=9)
    im.save(buf,'PNG');return buf.getvalue()
DATA=[sample_image('lightblue'),sample_image('palegreen'),sample_image('pink')]
def sample(n=1):
    return {'article_url':pin.HOME+'sf-daily-product-51ef4e7ac4437c3537f2/','article_id':9740,'short_title':'テスト用の写真カード','kind':'theme' if n>1 else 'product','approved_for_pinterest':True,'photos':[{'url':pin.HOME+f'wp-content/uploads/2027/01/test-{i}.png','sha256':hashlib.sha256(DATA[i]).hexdigest(),'rights':'owner_photo','evidence':'owner-confirmed','composite_allowed':True,'credit':'撮影：テスト'} for i in range(n)]}
def manifest(s):return json.dumps({'schema':1,'entries':[s]})
class TestFeed(unittest.TestCase):
    def test_approval_required(self):
        a=sample();self.assertEqual(pin.read_manifest(manifest(a)),[a])
        for field,value in [('approved_for_pinterest',False),('article_url','https://bad.invalid/a/'),('kind','theme')]:
            b=copy.deepcopy(a);b[field]=value
            with self.assertRaises(ValueError):pin.read_manifest(manifest(b))
        for field,value in [('url','https://image.rakuten.co.jp/test/image.jpg'),('url','https://m.media-amazon.com/images/I/test.jpg'),('evidence','unknown'),('composite_allowed',False),('sha256','wrong')]:
            b=copy.deepcopy(a);b['photos'][0][field]=value
            with self.assertRaises(ValueError):pin.read_manifest(manifest(b))
        b=sample(2);b['photos'][1]=b['photos'][0]
        with self.assertRaises(ValueError):pin.read_manifest(manifest(b))
    def test_photo_identity_and_resolution(self):
        a=sample()['photos'][0]
        image=pin.approved_image(a,lambda _:DATA[0]);self.assertEqual(image.size,(850,760))
        with self.assertRaises(ValueError):pin.approved_image(a,lambda _:DATA[1])
        buf=io.BytesIO();Image.new('RGB',(128,128)).save(buf,'PNG');raw=buf.getvalue();a['sha256']=hashlib.sha256(raw).hexdigest()
        with self.assertRaises(ValueError):pin.approved_image(a,lambda _:raw)
    def test_output(self):
        for n in [1,2,3]:
            a=sample(n);im=[pin.approved_image(x,lambda _,i=i:DATA[i]) for i,x in enumerate(a['photos'])]
            b=pin.art(a,im)
            with Image.open(io.BytesIO(b)) as out:self.assertEqual((out.size,out.format),((1000,1500),'PNG'))
            if n==1:self.assertGreater(len(b),10000)
        with self.assertRaises(ValueError):pin.art(sample(),[])
    def test_original_pin_bytes(self):
        a=sample()
        p=a['photos'][0]
        p.update(rights='licensed_for_pinterest_original',evidence='https://example.com/image-policy',original_allowed=True,composite_allowed=False)
        self.assertEqual(pin.read_manifest(manifest(a)),[a])
        self.assertEqual(pin.original_photo(p,lambda _:DATA[0]),(DATA[0],'png','image/png'))
        buf=io.BytesIO()
        Image.new('RGB',(800,900),'pink').save(buf,'JPEG',quality=91)
        jpg=buf.getvalue();p['sha256']=hashlib.sha256(jpg).hexdigest()
        self.assertEqual(pin.original_photo(p,lambda _:jpg),(jpg,'jpg','image/jpeg'))
        item=pin.make_item(a,pin.HOME+'sf-pinterest-pins/9740-original.jpg',len(jpg),NOW,'image/jpeg')
        parsed=pin.parsefeed(pin.build([item],NOW))
        self.assertEqual(parsed[0].find('enclosure').get('type'),'image/jpeg')
        self.assertIn(p['credit'],parsed[0].findtext('description'))
        self.assertEqual(pin.choose([a],[],{'9740-original.jpg'},NOW.date()),[])
        p['original_allowed']=False
        with self.assertRaises(ValueError):pin.read_manifest(manifest(a))
    def test_duplicate_guard(self):
        a=sample();yesterday=NOW-dt.timedelta(days=1)
        old=pin.make_item(a,pin.HOME+'sf-pinterest-pins/9740.png',500,yesterday)
        parsed=pin.parsefeed(pin.build([old],yesterday))
        self.assertEqual(parsed[0].find('enclosure').get('url'),pin.HOME+'sf-pinterest-pins/9740.png')
        self.assertEqual(pin.choose([a],parsed,set(),NOW.date()),[])
        self.assertEqual(pin.choose([a],[],{'9740.png'},NOW.date()),[])
        self.assertEqual(pin.choose([a],[],{'9740-photo.png'},NOW.date()),[])
        self.assertEqual(pin.choose([a],[],set(),NOW.date()),[a])
        b=copy.deepcopy(a);b['article_id']=9741;b['article_url']=pin.HOME+'another-approved-article/'
        new=pin.make_item(b,pin.HOME+'sf-pinterest-pins/9741-photo.png',800,NOW)
        self.assertEqual(pin.choose([a],[new],set(),NOW.date()),[])
        updated=pin.parsefeed(pin.build([new]+parsed,NOW))
        self.assertEqual(updated[1].findtext('guid'),a['article_url'])
        self.assertEqual(updated[1].find('enclosure').get('url'),pin.HOME+'sf-pinterest-pins/9740.png')
    def test_no_approved_no_new(self):
        self.assertEqual(pin.choose(pin.read_manifest('{"schema":1,"entries":[]}'),[],set(),NOW.date()),[])
    def test_article_match(self):
        a=sample()
        def good(url):
            if '/wp-json/' in url:return json.dumps({'id':9740,'link':a['article_url'],'status':'publish','title':{'rendered':'Test verified article'}}).encode()
            return 'Test verified article アフィリエイト'.encode()
        self.assertEqual(pin.read_article(a,good)['id'],9740)
        def bad(url):
            return json.dumps({'id':9741,'link':a['article_url'],'status':'publish'}).encode()
        with self.assertRaises(ValueError):pin.read_article(a,bad)
if __name__=='__main__':unittest.main()
