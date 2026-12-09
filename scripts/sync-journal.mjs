// Pulls the last 30 live trades from the Notion trading journal and writes
// their net R (plus the current losing streak) to the site's Supabase settings.
// Runs in GitHub Actions. Needs NOTION_TOKEN and SUPABASE_SERVICE_ROLE_KEY secrets.

const NOTION_DB = process.env.NOTION_DATABASE_ID || '8ad7553c-37f4-43a6-ad2c-22a99d022f1b';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://xbaxsyfeotsbwyfkuyft.supabase.co';
const { NOTION_TOKEN, SUPABASE_SERVICE_ROLE_KEY } = process.env;

if (!NOTION_TOKEN || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing NOTION_TOKEN or SUPABASE_SERVICE_ROLE_KEY secret.');
  process.exit(1);
}

async function lastLiveTrades(n) {
  const res = await fetch(`https://api.notion.com/v1/databases/${NOTION_DB}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      page_size: n,
      filter: { property: 'Backtest / Live / FT', select: { equals: 'Live' } },
      sorts: [{ property: 'Date', direction: 'descending' }]
    })
  });
  if (!res.ok) throw new Error(`Notion ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return json.results
    .map(p => ({
      n: p.properties['Trade #']?.number,
      date: p.properties['Date']?.date?.start,
      r: p.properties['R Outcome']?.number
    }))
    .filter(t => typeof t.r === 'number');
}

const trades = await lastLiveTrades(30); // newest first
const net = Math.round(trades.reduce((s, t) => s + t.r, 0) * 100) / 100;
let streak = 0;
for (const t of trades) { if (t.r < 0) streak++; else if (t.r > 0) break; }
const wins = trades.filter(t => t.r > 0).length, losses = trades.filter(t => t.r < 0).length;

console.log(`Trades read: ${trades.length} (newest #${trades[0]?.n} on ${trades[0]?.date})`);
console.log(`Net R: ${net} | W ${wins} / L ${losses} | current losing streak: ${streak}`);

const res = await fetch(`${SUPABASE_URL}/rest/v1/settings?user_id=not.is.null`, {
  method: 'PATCH',
  headers: {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation'
  },
  body: JSON.stringify({
    rolling30_r: net,
    journal_trades: trades.length,
    journal_wins: wins,
    journal_losses: losses,
    journal_streak: streak,
    journal_synced_at: new Date().toISOString()
  })
});
if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
const rows = await res.json();
if (!rows.length) throw new Error('No settings row found. Create your account on the site and save Settings once.');
console.log(`Updated ${rows.length} settings row(s).`);
