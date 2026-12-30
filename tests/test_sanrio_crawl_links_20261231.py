import importlib.util,unittest
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'scripts'/'sanrio-crawl-links-20261231.py';s=importlib.util.spec_from_file_location('pilot',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Pilot(unittest.TestCase):
 def test_reversible_for_every_source(self):
  for sid,slug,stamp,targets in m.SOURCES:
   for raw in ['<p>商品</p><a href="https://a.r10.to/original">楽天</a><img src="a.jpg">','<!-- wp:paragraph -->\n<p>商品</p>\n<!-- /wp:paragraph -->']:
    new=m.append_block(raw,sid,targets);self.assertTrue(new.startswith(raw));self.assertEqual(new[:len(raw)],raw)
    self.assertTrue(all(m.Tags(new).has(m.page_url(t[2])) for t in targets));self.assertEqual(m.Tags(new).images,m.Tags(raw).images)
    self.assertIn(m.MARK,new)
    with self.assertRaises(m.Check):m.append_block(new,sid,targets)
 def test_exact_seven_and_control_isolation(self):
  source={r[0] for r in m.SOURCES};target={t[1] for r in m.SOURCES for t in r[3]};control={t[1] for t in m.CONTROLS}
  self.assertEqual(len(source),6);self.assertEqual(len(target),7);self.assertEqual(len(control),7)
  self.assertFalse(source&target or source&control or target&control)
 def test_relative_link_duplicate(self):
  sid,_,_,targets=m.SOURCES[0]
  with self.assertRaises(m.Check):m.append_block('<a href="/'+targets[0][2]+'/">link</a>',sid,targets)
 def test_offsite_same_path_not_duplicate(self):
  sid,_,_,targets=m.SOURCES[0];raw='<a href="https://example.org/'+targets[0][2]+'/">not same</a>'
  self.assertTrue(m.append_block(raw,sid,targets).startswith(raw))
if __name__=='__main__':unittest.main()
