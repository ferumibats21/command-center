// Ringkasan harga bulanan (harga pertama dan terakhir tiap bulan) untuk heatmap.
export function monthly(rows) {
  const m = {};
  for (const r of rows) {
    const month = r.day.slice(0, 7), k = r.symbol + "|" + month;
    const x = m[k] || (m[k] = { symbol: r.symbol, month, open_day: r.day, open_val: r.value, close_day: r.day, close_val: r.value });
    if (r.day < x.open_day) { x.open_day = r.day; x.open_val = r.value; }
    if (r.day > x.close_day) { x.close_day = r.day; x.close_val = r.value; }
  }
  return Object.values(m);
}

async function main() {
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
  for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_KEY })) {
    if (!v) { console.error("Secret hilang: " + k); process.exit(1); }
  }
  const rest = SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/";
  const H = { apikey: SUPABASE_SERVICE_KEY, "Content-Type": "application/json" };
  if (!SUPABASE_SERVICE_KEY.startsWith("sb_")) H.Authorization = "Bearer " + SUPABASE_SERVICE_KEY;

  let all = [], off = 0;
  for (;;) {
    const r = await fetch(`${rest}price_history?select=symbol,day,value&order=day.asc&limit=1000&offset=${off}`, { headers: H });
    if (!r.ok) throw new Error("gagal baca price_history: " + r.status + " " + (await r.text()));
    const a = await r.json(); all = all.concat(a.map((x) => ({ symbol: x.symbol, day: x.day, value: Number(x.value) })));
    if (a.length < 1000) break; off += 1000;
  }
  const rows = monthly(all);
  for (let i = 0; i < rows.length; i += 500) {
    const r = await fetch(`${rest}price_monthly?on_conflict=symbol,month`, {
      method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows.slice(i, i + 500)),
    });
    if (!r.ok) throw new Error("gagal simpan price_monthly: " + r.status + " " + (await r.text()));
  }
  const by = {};
  for (const x of rows) (by[x.symbol] ||= []).push(x.month);
  for (const [s, ms] of Object.entries(by)) { ms.sort(); console.log(`${s}: ${ms.length} bulan, dari ${ms[0]} sampai ${ms[ms.length - 1]}`); }
  console.log(`Tersimpan ${rows.length} baris price_monthly dari ${all.length} harga harian.`);
}
if (!process.env.MONTHLY_TEST) await main();
