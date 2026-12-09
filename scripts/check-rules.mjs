// Pure-rule tests for the council. No network, no clock.
// Run: node scripts/check-rules.mjs  (Node ≥22 strips the TS types)
import { runCouncil, tallyOf, THRESHOLDS } from "../src/lib/verdict/rules.ts";

let pass = 0;
let fail = 0;
function check(name, cond) {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`FAIL: ${name}`);
  }
}

const base = {
  change24hPct: null, buys24h: null, sells24h: null, liquidityUsd: null,
  hourlyVolPct: null, priceVs7dPct: null, inTrending: null, turnoverPct: null,
  volumeBurstX: null, poolAgeHours: null, top10Pct: null,
};
const vote = (signals, id) => runCouncil({ ...base, ...signals }).find((v) => v.pestId === id);

// FIB
check("fib green buys", vote({ change24hPct: 5 }, "fib").vote === "BUY");
check("fib red sells", vote({ change24hPct: -0.1 }, "fib").vote === "SELL");
check("fib zero buys", vote({ change24hPct: 0 }, "fib").vote === "BUY");
check("fib null nodata", vote({}, "fib").vote === "NO_DATA");

// JACK
check("jack 30 buys", vote({ top10Pct: THRESHOLDS.jackTop10MaxPct }, "jack").vote === "BUY");
check("jack 30.1 sells", vote({ top10Pct: 30.1 }, "jack").vote === "SELL");
check("jack null nodata", vote({}, "jack").vote === "NO_DATA");

// SKEETER
check("skeeter more buys", vote({ buys24h: 10, sells24h: 9 }, "skeeter").vote === "BUY");
check("skeeter tie buys", vote({ buys24h: 10, sells24h: 10 }, "skeeter").vote === "BUY");
check("skeeter more sells", vote({ buys24h: 9, sells24h: 10 }, "skeeter").vote === "SELL");
check("skeeter half null nodata", vote({ buys24h: 5 }, "skeeter").vote === "NO_DATA");

// GADFLY
check("gadfly 50k buys", vote({ liquidityUsd: 50_000 }, "gadfly").vote === "BUY");
check("gadfly 49999 sells", vote({ liquidityUsd: 49_999 }, "gadfly").vote === "SELL");

// VESPA
check("vespa 8 buys", vote({ hourlyVolPct: 8 }, "vespa").vote === "BUY");
check("vespa 8.1 sells", vote({ hourlyVolPct: 8.1 }, "vespa").vote === "SELL");

// DROS
check("dros 72h buys", vote({ poolAgeHours: 72 }, "dros").vote === "BUY");
check("dros 71h sells", vote({ poolAgeHours: 71 }, "dros").vote === "SELL");

// MAGPIE
check("magpie trending up buys", vote({ inTrending: true, change24hPct: 2 }, "magpie").vote === "BUY");
check("magpie trending down sells", vote({ inTrending: true, change24hPct: -2 }, "magpie").vote === "SELL");
check("magpie absent nodata", vote({ inTrending: false }, "magpie").vote === "NO_DATA");
check("magpie absent reason", vote({ inTrending: false }, "magpie").reasonKey === "reason.magpie.notTrending");
check("magpie failed nodata", vote({ inTrending: null }, "magpie").vote === "NO_DATA");

// HOVER
check("hover above buys", vote({ priceVs7dPct: 0.5 }, "hover").vote === "BUY");
check("hover below sells", vote({ priceVs7dPct: -0.5 }, "hover").vote === "SELL");

// MIDGE
check("midge 25 buys", vote({ turnoverPct: 25 }, "midge").vote === "BUY");
check("midge 24.9 sells", vote({ turnoverPct: 24.9 }, "midge").vote === "SELL");

// CICADA
check("cicada 1x buys", vote({ volumeBurstX: 1 }, "cicada").vote === "BUY");
check("cicada 0.9 sells", vote({ volumeBurstX: 0.9 }, "cicada").vote === "SELL");

// Council shape + tally law
const all = runCouncil(base);
check("council has 10 votes", all.length === 10);
check("council order is canon", all.map((v) => v.pestId).join(",") === "fib,jack,skeeter,gadfly,vespa,dros,magpie,hover,midge,cicada");
check("all-null council is NO_CALL", tallyOf(all).verdict === "NO_CALL");

const threeBuy = runCouncil({ ...base, change24hPct: 5, liquidityUsd: 100_000, poolAgeHours: 100 });
check("3 data votes still NO_CALL", tallyOf(threeBuy).verdict === "NO_CALL");
const fourBuy = runCouncil({ ...base, change24hPct: 5, liquidityUsd: 100_000, poolAgeHours: 100, turnoverPct: 40 });
check("4 buys is BUY", tallyOf(fourBuy).verdict === "BUY");
const tie = runCouncil({ ...base, change24hPct: 5, liquidityUsd: 100_000, poolAgeHours: 10, turnoverPct: 1 });
check("2-2 tie is NO_CALL", tallyOf(tie).verdict === "NO_CALL");

console.log(`check-rules: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
