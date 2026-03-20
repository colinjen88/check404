const fs = require('fs');

const baseUrl = process.argv[2] || 'https://shiny.com.tw/official/';
const CONCURRENCY = parseInt(process.argv[3]) || 5;
const FETCH_TIMEOUT = 15000;

// 副檔名判斷為靜態資源（不需爬取內容，直接歸類）
const RESOURCE_EXT = /\.(css|js|png|jpe?g|gif|ico|svg|woff2?|ttf|eot|pdf|zip|webp|mp4|mp3|otf|map)(\?.*)?$/i;
function looksLikeResource(url) {
    try { return RESOURCE_EXT.test(new URL(url).pathname); } catch { return false; }
}

const visited  = new Set();
const queued   = new Set([baseUrl]);
const toVisit  = [baseUrl];
const pageUrls     = new Set(); // HTML 頁面
const resourceUrls = new Set(); // 圖片、CSS、JS 等資源

async function fetchUrl(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

    try {
        const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
            signal: controller.signal
        });
        clearTimeout(timer);

        if (!response.ok) return;

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) {
            resourceUrls.add(url); // href 連結但回應非 HTML → 歸為資源
            return;
        }

        pageUrls.add(url);
        const html = await response.text();

        // --- 收集 href 連結（可能是頁面或資源）---
        const hrefRegex = /href=["'](.*?)["']/gi;
        let match;
        while ((match = hrefRegex.exec(html)) !== null) {
            const link = match[1];
            if (link.startsWith('#') ||
                /^(javascript:|mailto:|tel:)/i.test(link)) continue;

            let abs;
            try { abs = new URL(link, url).href; } catch { continue; }
            abs = abs.split('#')[0];
            if (!abs.startsWith(baseUrl)) continue;

            if (looksLikeResource(abs)) {
                resourceUrls.add(abs); // 副檔名是資源 → 直接歸類，不爬
            } else if (!visited.has(abs) && !queued.has(abs)) {
                queued.add(abs);
                toVisit.push(abs);    // 可能是頁面 → 加入爬取佇列
            }
        }

        // --- 收集 src 資源（img、script 等，直接歸為資源）---
        const srcRegex = /src=["'](.*?)["']/gi;
        while ((match = srcRegex.exec(html)) !== null) {
            const link = match[1];
            if (!link || /^(data:|javascript:)/i.test(link)) continue;

            let abs;
            try { abs = new URL(link, url).href; } catch { continue; }
            abs = abs.split('#')[0];
            if (abs.startsWith(baseUrl)) {
                resourceUrls.add(abs);
            }
        }
    } catch (error) {
        clearTimeout(timer);
        if (error.name === 'AbortError') {
            console.error(`[逾時] ${url}`);
        } else {
            console.error(`[錯誤] 無法爬取 ${url}: ${error.message}`);
        }
    }
}

async function crawl() {
    console.log(`開始爬取網站: ${baseUrl}  (並發數: ${CONCURRENCY})`);

    const pending = new Set();

    while (toVisit.length > 0 || pending.size > 0) {
        while (pending.size < CONCURRENCY && toVisit.length > 0) {
            const url = toVisit.shift();
            if (visited.has(url)) continue;
            visited.add(url);
            console.log(`[${visited.size}] 爬取: ${url}`);
            const p = fetchUrl(url).finally(() => pending.delete(p));
            pending.add(p);
        }
        if (pending.size > 0) await Promise.race(pending);
    }

    const sortedPages     = [...pageUrls].sort();
    const sortedResources = [...resourceUrls].sort();

    fs.writeFileSync('urls_pages.json',     JSON.stringify(sortedPages,     null, 2), 'utf8');
    fs.writeFileSync('urls_pages.txt',      sortedPages.join('\n'),                   'utf8');
    fs.writeFileSync('urls_resources.json', JSON.stringify(sortedResources, null, 2), 'utf8');
    fs.writeFileSync('urls_resources.txt',  sortedResources.join('\n'),               'utf8');

    console.log(`\n爬蟲執行完畢！`);
    console.log(`  頁面網址：${sortedPages.length} 個 → urls_pages.json / urls_pages.txt`);
    console.log(`  靜態資源：${sortedResources.length} 個 → urls_resources.json / urls_resources.txt`);
}

crawl();
