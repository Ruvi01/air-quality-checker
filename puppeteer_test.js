const puppeteer = require('puppeteer');

(async ()=>{
  const cityToTest = process.argv[2] || 'London';
  const port = process.argv[3] || process.env.PORT || '5500';
  const url = `http://localhost:${port}/`;
  // Start a minimal static HTTP server to serve the project files
  const http = require('http');
  const fs = require('fs');
  const path = require('path');

  const server = http.createServer((req, res)=>{
    try{
      const reqPath = req.url.split('?')[0];
      let filePath = reqPath === '/' ? '/index.html' : reqPath;
      filePath = path.join(process.cwd(), decodeURIComponent(filePath));
      if(!filePath.startsWith(process.cwd())){
        res.writeHead(403); res.end('Forbidden'); return;
      }
      if(fs.existsSync(filePath) && fs.statSync(filePath).isFile()){
        const ext = path.extname(filePath).toLowerCase();
        const mime = {
          '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg'
        }[ext] || 'application/octet-stream';
        res.writeHead(200, {'Content-Type': mime});
        fs.createReadStream(filePath).pipe(res);
      }else{
        res.writeHead(404); res.end('Not found');
      }
    }catch(e){ res.writeHead(500); res.end('Server error'); }
  });
  await new Promise((resolve, reject)=>{
    server.listen(port, '127.0.0.1', (err)=> err ? reject(err) : resolve());
  });

  const browser = await puppeteer.launch({args: ['--no-sandbox','--disable-setuid-sandbox']});
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(30000);

  try{
    await page.goto(url, {waitUntil: 'networkidle2'});

    // If run in mock mode, override window.fetch to return a fake WAQI response
    const mockMode = process.argv[4] === 'mockUnknown';
    if(mockMode){
      await page.evaluate(()=>{
        window._origFetch = window.fetch;
        window.fetch = function(url, opts){
          try{
            if(typeof url === 'string' && url.includes('api.waqi.info')){
              const fake = {
                status: 'ok',
                data: {
                  aqi: 'n/a',
                  city: { name: document.getElementById('cityInput')?.value || 'Mock City' },
                  iaqi: { pm25:{v: '—'}, pm10:{v: '—'}, co:{v:'—'}, no2:{v:'—'}, o3:{v:'—'}, so2:{v:'—'} },
                  time: { s: new Date().toLocaleString() }
                }
              };
              return Promise.resolve({ ok: true, status: 200, json: ()=>Promise.resolve(fake) });
            }
          }catch(e){/* ignore */}
          return window._origFetch(url, opts);
        };
      });
    }

    // Wait for input
    await page.waitForSelector('#cityInput', {timeout:5000});
    await page.evaluate((c)=>{ document.getElementById('cityInput').value = c; }, cityToTest);
    await page.click('#checkBtn');

    // Wait for either resultArea to show or offline banner
    await page.waitForFunction(()=>{
      const r = document.getElementById('resultArea');
      const off = document.getElementById('offline');
      return (r && !r.classList.contains('hidden')) || (off && !off.classList.contains('hidden'));
    }, {timeout:20000});

    // Give a moment for content to populate
    await new Promise(r=>setTimeout(r,1000));

    const result = await page.evaluate(()=>{
      const city = document.getElementById('cityName')?.textContent?.trim() || null;
      const aqi = document.getElementById('aqiBadge')?.textContent?.trim() || null;
      const health = document.getElementById('healthBox')?.textContent?.trim() || null;
      const update = document.getElementById('updateInfo')?.textContent?.trim() || null;
      const pollutants = Array.from(document.querySelectorAll('#pollutantList li')).map(li=>li.textContent.trim());
      const offline = !document.getElementById('offline')?.classList.contains('hidden');
      return {city, aqi, health, update, pollutants, offline};
    });

    console.log(JSON.stringify({status:'ok', testedCity: cityToTest, observed: result}, null, 2));
  }catch(err){
    console.error(JSON.stringify({status:'error', message: err.message}));
  }finally{
    await browser.close();
    process.exit(0);
  }
})();
