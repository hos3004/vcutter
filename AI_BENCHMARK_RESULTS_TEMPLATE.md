# VCutter AI Benchmark Results Template

Benchmark date:

Reviewer:

Sample set:

Decision weights:

| Category | Weight |
|---|---:|
| Arabic transcript accuracy | 30 |
| Timestamp accuracy | 15 |
| Clip usefulness / human approval rate | 25 |
| Cost | 10 |
| Latency | 5 |
| Integration difficulty | 5 |
| Privacy | 5 |
| File size support | 5 |

## Sample Inventory

| sample name | duration | dialect/accent | audio quality | reference transcript | notes |
|---|---:|---|---|---|---|
|  |  |  |  | yes/no |  |

## Provider Results

| sample name | duration | dialect/accent | audio quality | provider | language setting | processing time | estimated cost | WER | CER | timestamp drift | diarization score | generated clip count | human-approved clip count | approval rate | notes |
|---|---:|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
|  |  |  |  |  | ar-EG |  |  |  |  |  |  |  |  |  |  |

## Provider Decision Matrix

| provider | transcript score | timestamp score | clip usefulness score | cost score | latency score | integration score | privacy score | file support score | weighted score | decision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
|  |  |  |  |  |  |  |  |  |  |  |

## Notes

- Record provider pricing assumptions beside each run.
- Mark WER/CER as not applicable when no reference transcript exists.
- Keep raw provider outputs outside committed files if they contain private media text.
- Do not publish or auto-create VCutter clips from benchmark output.
