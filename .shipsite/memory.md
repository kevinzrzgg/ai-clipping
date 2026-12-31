# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-27 · Checkout recovery (挽回) is disabled by default: a checkout is reminder-eligible only if it expired unpaid AND the buyer ticked the explicit consent checkbox (?remind=1 on the checkout call) AND no reminder was sent yet (c — why: Owner request orq_r1yqgmxglt: aggregate counts could not prove who abandoned payment, so no reminder may be sent without a stored explicit consent; reminders ship off until a qualifying record exists. (from run_6aa26000-b69)

## Open issues
- 2026-12-31 · migrations/0005_shipsite_sessions.sql is written and committed but NOT yet applied to remote D1 (preview + production): `npx wrangler d1 migrations apply DB --env preview --remote` then `--env production` — blocked twice (from run_014fb796-49d)
- 2026-12-24 · Waffo live (prod) product version still bills creator/Pro trial 3.99; the $2 first month is set on the test version only. When the owner adds live payment keys (PAYMENT_MERCHANT_ID / PAYMENT_PRIVATE_KEY), run the live up — why: Waffo update-product with test keys reported "To update the live product, use update() with a production API key"; no live credentials exist in the environment yet ($SHIPSITE_SECRET_NAMES has only PAYMENT_TEST_*). (from run_74fb60f4-b36)

## Lessons
- 2026-12-23 · AI Clipping 渲染「播放中」瞬间时，播放控件本身要同时翻到 Pause（图标、可见文字、aria-label 三者都翻），不能只靠外层 data-state；渲染器按屏幕上控件的可见状态量 play-pause。拖入态同理：拖入瞬间拖放区的边和文案要真的变。 — why: run render（2026-12-23）量出 [tool-states:play-pause]：result-playing 画面里仍显示 Play 即判阻断；记忆里已有的类名教训（.is-playing）只解决了 CSS 选择器，控件文字和 aria-label 也要在瞬间里翻转。 (from run_b6bbc593-33e-design)
- 2026-12-22 · AI Clipping 首屏工具的控件状态必须用类名切换（播放中加 .is-playing，拖入加 .is-over），不要只靠 aria-label 属性选择器；上传区、次级按钮和输入框的边要 ≥3:1（用 --line #8fd0c8 或 surface-alt #0b5451，不要 #2a9a93）。 — why: 渲染器的控件状态表不识别属性选择器，首轮把它量成「没有 Pause 样式」；#2a9a93 对 #14706c 只有 1.4:1，被量成对比度不足。 (from run_2fc37a7f-991-design)
