const {test,expect}=require('@playwright/test');
test('diagnostics retain only bounded status labels',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>{
  for(let i=0;i<31;i++)window.sphDiagnostic('写真','成功');
  window.sphDiagnostic('AI','失敗');
  window.sphDiagnostic('AI','private text');
 });
 await page.reload();
 const rows=(await page.locator('#operationRows').textContent()).split('\n');
 expect(rows).toHaveLength(30);
 expect(rows[0]).toContain('AI 失敗');
 expect(rows.join('')).not.toContain('private text');
});
