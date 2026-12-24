// A made-up Common Game results page of one board, laid out as theirs are. Their real pages can't be
// reached from a test (docs/DESIGN.md, "Data sources"), so this stands in.

const hand = (seat: string, [s, h, d, c]: [string, string, string, string]) =>
  `<td id="board_1_setup_${seat}"><div><span class="spade"></span> ${s}</div><div><span class="heart"></span> ${h}</div>` +
  `<div><span class="diamond"></span> ${d}</div><div><span class="club"></span> ${c}</div></td>`;

export const COMMON_GAME_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>The Common Game Top 50 Page</title></head><body>
<h2>Top 50 Ranking</h2>
<div id="board_1" class="span12 well"><div class="span6"><h2> Board 1 (10/16/26)</h2>
<div id="board_setup_dealer">N Deals</div><div id="board_setup_vul">None Vul</div>
<table><tbody><tr>${hand("north", ["AQ84", "QT98", "J", "KQ43"])}${hand("west", ["J9532", "A7", "KQ84", "96"])}
${hand("east", ["K", "KJ632", "AT962", "75"])}${hand("south", ["T76", "54", "753", "AJT82"])}</tr></tbody></table>
<div id="board_1_setup_dda">Optimal Contract&nbsp;&#8722;50: EW&nbsp;3<span>♦</span>=</div>
<div id="stats_1"><table><tbody><tr><td>110</td><td>45</td><td>60</td><td>70</td></tr><tr><td>&#8722;50</td><td>27</td><td>40</td><td>20</td></tr></tbody></table></div>
</div><div class="span6"></div></div></body></html>`;
