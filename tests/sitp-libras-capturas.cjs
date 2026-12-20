const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  fs.mkdirSync('capturas-sitp-libras', {recursive:true});
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({viewport:{width,height:844},deviceScaleFactor:1});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto('http://127.0.0.1:8765/primeiroano/sitp/indexsitp.html', {waitUntil:'domcontentloaded'});
      await page.locator('.element[data-z="1"]').waitFor();
      assert.equal(await page.locator('.element[data-z]').evaluateAll(nodes => new Set(nodes.map(n => Number(n.dataset.z)).filter(z => z >= 1 && z <= 118)).size),118);
      for (const z of [1,21,118]) {
        await page.locator('.element[data-z="'+z+'"]').evaluate(el=>el.click());
        await page.waitForFunction(() => document.getElementById('modalLibrasPlay')?.getAttribute('aria-label')?.includes('de '));
        const labels=await page.locator('#modalSectionTabs .modal-tab').allTextContents();
        assert.equal(labels.at(-1).trim(),'Sinalização em Libras');
        assert.equal(await page.locator('.modal-body .info-card').last().getAttribute('id'),'modalLibras');
        if(width===390){
          await page.locator('#modalSectionTabs .modal-tab').last().evaluate(el=>el.click());
          assert.equal(await page.locator('#modalLibras').evaluate(el=>getComputedStyle(el).display),'block');
          assert.equal(await page.locator('.modal-body .info-card').first().evaluate(el=>getComputedStyle(el).display),'none');
        }
        if(z===1){
          await page.screenshot({path:'capturas-sitp-libras/sitp-'+width+'-aba-libras.png'});
        }
        await page.locator('#modalLibrasPlay').evaluate(el=>el.click());
        const src=await page.locator('#modalLibrasVideo').getAttribute('src');
        assert.match(src,new RegExp('S[0-9]{3}[.]mp4
        if(z===21 && !src.includes('/archive/libras/videos/')) throw Error('Recorte de arquivo não encontrado');
        if(z===1 && width===390){
          await page.screenshot({path:'capturas-sitp-libras/sitp-390-video-libras.png'});
        }
        await page.evaluate(()=>fecharModal());
        assert.equal(await page.locator('#modalLibrasVideo').getAttribute('src'),null);
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
));
        if(z===21 && !src.includes('/archive/libras/videos/')) throw Error('Recorte de arquivo não encontrado');
        if(z===1 && width===390){
          await page.screenshot({path:'capturas-sitp-libras/sitp-390-video-libras.png'});
        }
        await page.evaluate(()=>fecharModal());
        assert.equal(await page.locator('#modalLibrasVideo').getAttribute('src'),null);
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
