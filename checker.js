const fs = require('fs');

async function check404() {
    const searchStr  = process.argv[2] || '';
    const replaceStr = process.argv[3] || '';
    const CONCURRENCY   = parseInt(process.argv[4]) || 10;
    const FETCH_TIMEOUT = 15000;

    // 讀取頁面與資源兩份清單
    const pagesFile    = 'urls_pages.json';
    const resourceFile = 'urls_resources.json';

    if (!fs.existsSync(pagesFile) && !fs.existsSync(resourceFile)) {
        console.error('找不到 urls_pages.json 或 urls_resources.json，請先執行 crawler.js。');
        return;
    }

    const pages     = fs.existsSync(pagesFile)    ? JSON.parse(fs.readFileSync(pagesFile,    'utf8')) : [];
    const resources = fs.existsSync(resourceFile) ? JSON.parse(fs.readFileSync(resourceFile, 'utf8')) : [];

    console.log(`準備檢測 頁面 ${pages.length} 個 + 資源 ${resources.length} 個 (並發數: ${CONCURRENCY})`);
    if (searchStr) {
        console.log(`套用替換規則：將 "${searchStr}" 替換為 "${replaceStr}"`);
    }

    const broken404Pages     = [];
    const broken404Resources = [];
    let completed = 0;
    const total = pages.length + resources.length;

    async function checkUrl(originalUrl, isResource) {
        let urlToCheck = originalUrl;
        if (searchStr) {
            urlToCheck = originalUrl.split(searchStr).join(replaceStr);
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

        try {
            const response = await fetch(urlToCheck, {
                method: 'GET',
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
                signal: controller.signal
            });
            clearTimeout(timer);
            completed++;

            if (response.status === 404) {
                console.log(`[404] ${urlToCheck}  (${completed}/${total})`);
                (isResource ? broken404Resources : broken404Pages).push(urlToCheck);
            } else if (!response.ok) {
                console.log(`[${response.status}] ${urlToCheck}  (${completed}/${total})`);
                (isResource ? broken404Resources : broken404Pages).push(`${urlToCheck} (Status: ${response.status})`);
            } else if (completed % 20 === 0) {
                const pct = Math.round(completed / total * 100);
                console.log(`[進度 ${pct}%] 已完成 ${completed}/${total}，頁面錯誤 ${broken404Pages.length} 個，資源錯誤 ${broken404Resources.length} 個`);
            }
        } catch (error) {
            clearTimeout(timer);
            completed++;
            const msg = error.name === 'AbortError' ? '請求逾時' : error.message;
            console.log(`[錯誤] ${urlToCheck}: ${msg}`);
            (isResource ? broken404Resources : broken404Pages).push(`${urlToCheck} (Error: ${msg})`);
        }
    }

    // 建立混合工作佇列：[url, isResource]
    const queue = [
        ...pages.map(u => [u, false]),
        ...resources.map(u => [u, true])
    ];

    const pending = new Set();
    let idx = 0;

    while (idx < queue.length || pending.size > 0) {
        while (pending.size < CONCURRENCY && idx < queue.length) {
            const [url, isRes] = queue[idx++];
            const p = checkUrl(url, isRes).finally(() => pending.delete(p));
            pending.add(p);
        }
        if (pending.size > 0) await Promise.race(pending);
    }

    // 輸出頁面結果
    fs.writeFileSync('404_pages.json', JSON.stringify(broken404Pages, null, 2), 'utf8');
    if (broken404Pages.length > 0) {
        fs.writeFileSync('404_pages.txt', broken404Pages.join('\n'), 'utf8');
    }

    // 輸出資源結果
    fs.writeFileSync('404_resources.json', JSON.stringify(broken404Resources, null, 2), 'utf8');
    if (broken404Resources.length > 0) {
        fs.writeFileSync('404_resources.txt', broken404Resources.join('\n'), 'utf8');
    }

    console.log('\n================================');
    console.log(`檢測完畢！總共檢查 ${total} 個網址。`);
    console.log(`  頁面 404：${broken404Pages.length} 個 → 404_pages.json${broken404Pages.length > 0 ? ' / 404_pages.txt' : ''}`);
    console.log(`  資源 404：${broken404Resources.length} 個 → 404_resources.json${broken404Resources.length > 0 ? ' / 404_resources.txt' : ''}`);
    if (broken404Pages.length === 0 && broken404Resources.length === 0) {
        console.log('太棒了，全部檢測都正常！');
    }
}

check404();
