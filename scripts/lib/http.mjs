export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 429/5xx/네트워크 오류만 재시도. 오류 메시지에 URL·키를 넣지 않는다. */
export async function getJson(url, headers = () => ({}), tries = 3) {
  for (let i = 1; ; i++) {
    let status = 'network';
    try {
      const r = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15000) });
      if (r.ok) return await r.json();
      status = r.status;
    } catch { /* 아래에서 처리 */ }
    const retry = status === 'network' || status === 429 || status >= 500;
    if (!retry || i >= tries) throw new Error(`요청 실패 (${status})`);
    await sleep(1000 * 2 ** i);
  }
}
