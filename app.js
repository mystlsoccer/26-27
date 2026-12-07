"use strict";
/* Builds the page from data.js. No need to edit this file. */

/* ---------- calculations ---------- */
// a goal entry is [team, player, minutes[]] or [team, player, count]
function goalCount(g){ return Array.isArray(g[2]) ? g[2].length : g[2]; }
var FORFEIT_SCORE = 3;
function goalsFor(m, team){
  // a forfeited game is recorded 3-0, with no goals credited to any player
  if(m.forfeit) return (m.forfeit === "home") === (team === m.home) ? 0 : FORFEIT_SCORE;
  return (m.goals || []).reduce(function(n, g){ return g[0] === team ? n + goalCount(g) : n; }, 0);
}
var played = ROUNDS.filter(function(r){ return r.played; });
var upcoming = ROUNDS.filter(function(r){ return !r.played; });

/* Handbook order: points, then goal difference, then head to head, then goals
   against. (Disciplinary record is the handbook's last tiebreaker; cards aren't
   recorded here, so teams still level fall back to alphabetical order.) */
function standings(){
  var rows = {}, h2h = {};
  TEAMS.forEach(function(t){ rows[t] = {team:t, p:0, w:0, d:0, l:0, gf:0, ga:0}; });
  played.forEach(function(r){
    r.matches.forEach(function(m){
      var h = goalsFor(m, m.home), a = goalsFor(m, m.away), H = rows[m.home], A = rows[m.away];
      H.p++; A.p++; H.gf += h; H.ga += a; A.gf += a; A.ga += h;
      if(h > a){ H.w++; A.l++; } else if(h < a){ A.w++; H.l++; } else { H.d++; A.d++; }
      h2h[m.home + "|" + m.away] = (h2h[m.home + "|" + m.away] || 0) + (h > a ? 3 : h === a ? 1 : 0);
      h2h[m.away + "|" + m.home] = (h2h[m.away + "|" + m.home] || 0) + (a > h ? 3 : a === h ? 1 : 0);
    });
  });
  var all = TEAMS.map(function(t){
    var r = rows[t]; r.gd = r.gf - r.ga; r.pts = r.w * 3 + r.d; return r;
  }).sort(function(x, y){ return y.pts - x.pts || y.gd - x.gd; });

  // teams still level on points and goal difference: a mini-league between them
  var out = [], i = 0;
  while(i < all.length){
    var j = i;
    while(j + 1 < all.length && all[j + 1].pts === all[i].pts && all[j + 1].gd === all[i].gd) j++;
    var tied = all.slice(i, j + 1);
    if(tied.length > 1){
      tied.sort(function(x, y){
        var xp = 0, yp = 0;
        tied.forEach(function(o){
          if(o.team !== x.team) xp += h2h[x.team + "|" + o.team] || 0;
          if(o.team !== y.team) yp += h2h[y.team + "|" + o.team] || 0;
        });
        return yp - xp || x.ga - y.ga || x.team.localeCompare(y.team);
      });
    }
    out = out.concat(tied);
    i = j + 1;
  }
  return out;
}
function scorers(){
  var map = {}, keys = [];
  var counted = played.slice();
  var po = typeof PLAYOFFS !== "undefined" ? PLAYOFFS : null;
  if(po && po.countGoals){
    counted.push({matches:Object.keys(po.games).map(function(k){ return {goals:po.games[k].goals || []}; })});
  }
  counted.forEach(function(r){
    r.matches.forEach(function(m){
      m.goals.forEach(function(g){
        if(g[1] === "Own goal" || g[1] === "Unknown") return;   // not a Golden Boot goal
        var k = g[1] + "|" + g[0];
        if(!map[k]){ map[k] = {player:g[1], team:g[0], goals:0}; keys.push(k); }
        map[k].goals += goalCount(g);
      });
    });
  });
  var pinned = typeof SCORER_PRIORITY !== "undefined" ? SCORER_PRIORITY : [];
  function pin(p){ var i = pinned.indexOf(p); return i === -1 ? pinned.length : i; }
  return keys.map(function(k){ return map[k]; }).sort(function(a, b){
    return b.goals - a.goals || pin(a.player) - pin(b.player) || a.player.localeCompare(b.player);
  });
}

/* ---------- helpers ---------- */
function roundName(r){ return r.name || ("Round " + r.round); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); }
function el(id){ return document.getElementById(id); }
function signed(n){ return n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0"; }
function scorerLines(m, team){
  // an "Unknown" goal counts in the score; it's listed by its minute alone, with
  // no name, and not at all if the minute wasn't recorded
  var gs = (m.goals || []).filter(function(g){ return g[0] === team && (g[1] !== "Unknown" || Array.isArray(g[2])); });
  return gs.map(function(g){
    var detail = Array.isArray(g[2])
      ? g[2].map(function(min){ return min + "'"; }).join(", ")
      : (g[2] > 1 ? "×" + g[2] : "");
    if(g[1] === "Unknown") return '<span><em>' + detail + '</em></span>';
    return '<span>' + esc(g[1]) + '<em>' + (detail ? " " + detail : "") + '</em></span>';
  }).join("");
}
function matchCard(m){
  var h = m.score ? m.score[0] : goalsFor(m, m.home), a = m.score ? m.score[1] : goalsFor(m, m.away);
  return '<article class="match' + (m.forfeit ? " is-forfeit" : "") + '">' +
    (m.tag ? '<p class="match-tag">' + esc(m.tag) + '</p>' : '') +
    '<div class="match-top">' +
      '<h4 class="club home">' + esc(m.home) + '</h4>' +
      '<span class="score">' + h + '<i>–</i>' + a + '</span>' +
      '<h4 class="club away">' + esc(m.away) + '</h4>' +
    '</div>' +
    (m.forfeit
      ? '<p class="forfeit">Forfeited</p>'
      : m.goals.length ? '<div class="scorers"><div class="home">' + scorerLines(m, m.home) + '</div><div class="away">' + scorerLines(m, m.away) + '</div></div>' : '') +
    (m.pens ? '<p class="forfeit">' + esc(m.pens) + ' won on penalties</p>' : '') +
  '</article>';
}
function fixtureRow(m){
  return '<li class="fixture"><span class="club home">' + esc(m.home) + '</span><span class="vs">VS</span><span class="club away">' + esc(m.away) + '</span></li>';
}

/* ---------- render ---------- */
var tbl = standings(), sc = scorers();
// every league goal, own goals included
var totalGoals = played.reduce(function(n, r){
  return n + r.matches.reduce(function(k, m){
    return k + (m.forfeit ? 0 : (m.goals || []).reduce(function(j, g){ return j + goalCount(g); }, 0));
  }, 0);
}, 0);
var matchesPlayed = played.reduce(function(n, r){ return n + r.matches.length; }, 0);
var last = played[played.length - 1];

el("stats").innerHTML =
  '<span>IFGSTL Gym</span><b aria-hidden="true">·</b>' +
  '<span>' + matchesPlayed + ' matches</span><b aria-hidden="true">·</b>' +
  '<span>' + totalGoals + ' goals</span>';

// league table
el("tableSub").textContent = (!upcoming.length && typeof PLAYOFFS !== "undefined" && PLAYOFFS)
  ? "Final regular-season standings" : roundName(last) + " standings";
el("tbody").innerHTML = tbl.map(function(r, i){
  return '<tr>' +
    '<td class="pos">' + (i + 1) + '</td>' +
    '<td class="name">' + esc(r.team) + '</td>' +
    '<td class="n">' + r.w + '</td><td class="n">' + r.d + '</td><td class="n">' + r.l + '</td>' +
    '<td class="pill-cell"><span class="pill lime">' + signed(r.gd) + '</span></td>' +
    '<td class="pill-cell"><span class="pill green">' + r.pts + '</span></td>' +
  '</tr>';
}).join("");

// top scorers: everyone on 2+, the rest folded away
var shown = sc.filter(function(s){ return s.goals >= 2; });
var rest = sc.filter(function(s){ return s.goals < 2; });
var rank = 0, prev = null;
var ownRank = typeof SCORER_OWN_RANK !== "undefined" ? SCORER_OWN_RANK : [];
el("boot").innerHTML = shown.map(function(s, i){
  if(s.goals !== prev || ownRank.indexOf(s.player) !== -1){ rank = i + 1; prev = s.goals; }
  return '<li><span class="rk">' + rank + '</span><span class="who">' + esc(s.player) + '</span>' +
    '<span class="club">' + esc(s.team) + '</span><span class="pill lime">' + s.goals + (s.goals === 1 ? " goal" : " goals") + '</span></li>';
}).join("");
if(typeof PLAYOFFS !== "undefined" && PLAYOFFS) el("bootNote").textContent = PLAYOFFS.countGoals ? "League and playoffs" : "Regular season";
if(rest.length){
  el("bootMoreLabel").textContent = rest.length + " more players on 1 goal";
  el("bootRest").textContent = rest.map(function(s){ return s.player + " (" + s.team + ")"; }).join(" · ");
} else { el("bootMore").hidden = true; }

// next matchday: every upcoming round on the first upcoming date
if(upcoming.length){
  var nextDay = upcoming[0].day;
  var sameDay = upcoming.filter(function(r){ return r.day === nextDay; });
  el("nextSub").textContent = nextDay + (sameDay.length > 1 ? " · Doubleheader" : "");
  if(sameDay.length > 1) el("nextBody").classList.add("two");
  el("nextBody").innerHTML = sameDay.map(function(r){
    return '<div class="fx-group"><h4>' + esc(roundName(r)) + '</h4><ul class="fixtures">' + r.matches.map(fixtureRow).join("") + '</ul></div>';
  }).join("");
  var later = upcoming.filter(function(r){ return r.day !== nextDay; });
  if(later.length > 1) el("laterBody").classList.add("two");
  el("laterBody").innerHTML = later.length
    ? later.map(function(r){ return '<div class="fx-group"><h4>' + esc(roundName(r)) + ' · ' + esc(r.day) + '</h4><ul class="fixtures">' + r.matches.map(fixtureRow).join("") + '</ul></div>'; }).join("")
    : '<p class="note">More fixtures coming soon.</p>';
} else {
  el("nextSub").textContent = "To be announced";
  el("laterBody").innerHTML = '<p class="note">More fixtures coming soon.</p>';
}

/* ---------- playoffs ---------- */
var PO = typeof PLAYOFFS !== "undefined" ? PLAYOFFS : null;
var poPlayed = [];   // playoff matchdays with results, shown alongside the league rounds
if(PO){
  var PG = PO.games;
  var shortDay = function(d){ return d.split(" ").map(function(w){ return /^\d/.test(w) ? w : w.slice(0, 3); }).join(" "); };
  var nick = function(t){ return t.split(" ")[0]; };
  var seedOf = function(t){ var i = PO.seeds.indexOf(t); return i === -1 ? "" : i + 1; };
  var known = function(t){ return {team:t}; };
  var tbd = function(mark, big, small){ return {mark:mark, big:big, small:small}; };

  // who is on each side of a game: a team, or a placeholder until it's decided
  var sides = function(k){
    if(k === "semi1") return [known(PO.seeds[0]), outcome("r1a", true)];
    if(k === "semi2") return [known(PO.seeds[1]), outcome("r1b", true)];
    if(k === "final") return [outcome("semi1", true), outcome("semi2", true)];
    if(k === "third") return [outcome("semi1", false), outcome("semi2", false)];
    return [known(PG[k].home), known(PG[k].away)];
  };
  // 0 or 1 for the side that won, null if not played yet
  var winnerIdx = function(k){
    var s = PG[k].score;
    if(!s) return null;
    if(s[0] !== s[1]) return s[0] > s[1] ? 0 : 1;
    return PG[k].pens === "home" ? 0 : PG[k].pens === "away" ? 1 : null;
  };
  function outcome(k, wantWinner){
    var w = winnerIdx(k), ss = sides(k);
    if(w !== null && ss[0].team && ss[1].team) return ss[wantWinner ? w : 1 - w];
    var what = wantWinner ? "Winner" : "Loser", mark = wantWinner ? "W" : "L";
    if(k === "semi1" || k === "semi2") return tbd(mark, "Semi " + k.slice(4), what.toLowerCase());
    if(!PG[k].home) return tbd(mark, k === "final" ? "Final" : "3rd place", what.toLowerCase());
    return tbd(mark, what, nick(PG[k].home) + " / " + nick(PG[k].away));
  }
  var sideName = function(s){
    return s.team || s.big + " " + s.small;   // "Winner Chevapi / Caballo", "Semi 1 winner"
  };

  // one team box. game + index adds the score once the game is played
  var slot = function(s, k, i, extra){
    var cls = "po-slot" + (extra ? " " + extra : ""), score = "";
    if(k && PG[k].score && s.team){
      var w = winnerIdx(k);
      cls += w === i ? " won" : " lost";
      score = '<b class="po-score">' + PG[k].score[i] + '</b>';
    }
    if(!s.team){
      return '<div class="' + cls + ' tbd"><span class="po-seed">' + s.mark + '</span>' +
        '<span class="po-name">' + esc(s.big) + '<small>' + esc(s.small) + '</small></span></div>';
    }
    var sub = "Seed " + seedOf(s.team) + (extra === "bye" ? " · Bye" : "");
    return '<div class="' + cls + '"><span class="po-seed">' + seedOf(s.team) + '</span>' +
      '<span class="po-name">' + esc(s.team) + '<small>' + sub + '</small></span>' + score + '</div>';
  };
  var pensNote = function(k){
    var s = PG[k].score;
    return s && s[0] === s[1] && winnerIdx(k) !== null ? '<p class="po-pens">Decided on penalties</p>' : '';
  };
  var VS = '<span class="po-vs">VS</span>';

  var r1Day = shortDay(PO.round1Day), finDay = shortDay(PO.finalsDay);
  var half = function(n, semi, r1){
    var ss = sides(semi), rs = sides(r1), win = outcome(semi, true);
    return '<div class="po-half">' +
      '<div class="po-win">' + (win.team
        ? slot(win, "final", n - 1, "berth")
        : '<div class="po-slot berth"><span class="po-seed">★</span><span class="po-name">Semi ' + n + '<small>Winner</small></span></div>') + '</div>' +
      '<div class="po-join"><span class="po-tag">Semi ' + n + ' · ' + finDay + '</span></div>' +
      '<div class="po-semi">' + slot(ss[0], semi, 0, "bye") + VS + slot(ss[1], semi, 1) + '</div>' + pensNote(semi) +
      '<div class="po-lower">' +
        '<div class="po-skip"><span>Seed ' + n + '<br>skips Round 1</span></div>' +
        '<div class="po-col">' +
          '<div class="po-stem"><span class="po-tag">Round 1 · ' + r1Day + '</span></div>' +
          '<div class="po-r1">' + slot(rs[0], r1, 0) + VS + slot(rs[1], r1, 1) + '</div>' + pensNote(r1) +
        '</div>' +
      '</div>' +
    '</div>';
  };
  var extra = function(title, k){
    var ss = sides(k);
    return '<div class="po-extra"><h4>' + title + '</h4><div class="po-row">' +
      slot(ss[0], k, 0) + VS + slot(ss[1], k, 1) + '</div>' + pensNote(k) + '</div>';
  };
  var champ = outcome("final", true);

  el("playoffsSub").textContent = PO.tagline || "";
  el("playoffsBody").innerHTML =
    '<div class="po-head">' +
      '<svg class="po-cup" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14c0 9-6 16-14 16S18 31 18 22z"/><path class="h" d="M18 12H9c0 9 4 14 10 15M46 12h9c0 9-4 14-10 15"/><path d="M28 38h8v9h-8zM20 47h24v8H20z"/><path class="s" d="M32 14l2.4 5 5.4.6-4 3.7 1.1 5.4-4.9-2.8-4.9 2.8 1.1-5.4-4-3.7 5.4-.6z"/></svg>' +
      (champ.team
        ? '<p class="po-champ">Champions<b>' + esc(champ.team) + '</b></p>'
        : '<span class="po-final-tag">The Final · ' + finDay + '</span>') +
    '</div>' +
    '<div class="po-tree">' + half(1, "semi1", "r1a") + half(2, "semi2", "r1b") +
      '<span class="po-vs po-final-vs">VS</span></div>' + pensNote("final") +
    '<div class="po-extras">' + extra("7th place · " + r1Day, "seventh") + extra("3rd place · " + finDay, "third") + '</div>' +
    (PO.prizes && PO.prizes.length ? '<ul class="po-prizes">' + PO.prizes.map(function(p){
      return '<li><span>' + esc(p[0]) + '</span><b>' + esc(p[1]) + '</b></li>';
    }).join("") + '</ul>' : '');

  // played playoff games, one "round" per matchday, for the Results sections
  [
    {day:PO.round1Day, name:"Playoff Round 1", keys:[["r1a", ""], ["r1b", ""], ["seventh", "7th place game"]]},
    {day:PO.finalsDay, name:"Playoff Finals", keys:[["semi1", "Semi-final 1"], ["semi2", "Semi-final 2"], ["third", "3rd place game"], ["final", "The Final"]]}
  ].forEach(function(d){
    var ms = d.keys.filter(function(k){ return PG[k[0]].score; }).map(function(k){
      var g = PG[k[0]], ss = sides(k[0]), w = winnerIdx(k[0]);
      return {home:sideName(ss[0]), away:sideName(ss[1]), score:g.score, goals:g.goals || [], tag:k[1],
              pens:g.score[0] === g.score[1] && w !== null ? sideName(ss[w]) : ""};
    });
    if(ms.length) poPlayed.push({name:d.name, day:d.day, matches:ms});
  });

  // once the league rounds are done, the playoff games become the next matchday
  if(!upcoming.length){
    var stages = [
      {day:PO.round1Day, name:"Playoffs · Round 1", keys:["r1a", "r1b"]},
      {day:PO.round1Day, name:"7th place game", keys:["seventh"]},
      {day:PO.finalsDay, name:"Semi-finals", keys:["semi1", "semi2"]},
      {day:PO.finalsDay, name:"3rd place game", keys:["third"]},
      {day:PO.finalsDay, name:"The Final", keys:["final"]}
    ].map(function(s){
      s.keys = s.keys.filter(function(k){ return !PG[k].score; });
      return s;
    }).filter(function(s){ return s.keys.length; });
    var group = function(s, withDay){
      return '<div class="fx-group"><h4>' + esc(s.name) + (withDay ? ' · ' + esc(s.day) : '') + '</h4><ul class="fixtures">' +
        s.keys.map(function(k){ var ss = sides(k); return fixtureRow({home:sideName(ss[0]), away:sideName(ss[1])}); }).join("") + '</ul></div>';
    };
    if(stages.length){
      var poDay = stages[0].day;
      var today = stages.filter(function(s){ return s.day === poDay; });
      var after = stages.filter(function(s){ return s.day !== poDay; });
      el("nextSub").textContent = poDay + " · Playoffs";
      el("nextBody").innerHTML = today.map(function(s){ return group(s, false); }).join("");
      el("laterBody").innerHTML = after.length
        ? after.map(function(s){ return group(s, true); }).join("")
        : '<p class="note">This is the last matchday of the season.</p>';
    } else {
      el("nextSub").textContent = "Season complete";
      el("laterBody").innerHTML = '<p class="note">That\'s the season. Thanks for playing.</p>';
    }
    el("fixturesKey").hidden = true;
  }
} else {
  el("playoffs").hidden = true;
  el("navPlayoffs").hidden = true;
}

// notices (e.g. a weekend off) sit at the top of Next Matchday
var notices = typeof NOTICES !== "undefined" ? NOTICES : [];
if(notices.length){
  el("next").querySelector(".title").insertAdjacentHTML("afterend", notices.map(function(n){
    return '<p class="notice">' + esc(n) + '</p>';
  }).join(""));
}

// latest results: the newest league round or playoff matchday
var shownRounds = played.concat(poPlayed);
var latest = shownRounds[shownRounds.length - 1];
el("latestTitle").textContent = roundName(latest) + " Results";
el("latestSub").textContent = latest.day;
el("latest").innerHTML = latest.matches.map(matchCard).join("");

// earlier rounds, newest first
var earlier = shownRounds.slice(0, -1).reverse();
el("earlier").innerHTML = earlier.length ? earlier.map(function(r){
  return '<div class="round"><div class="label"><h3>' + esc(roundName(r)) + '</h3><span>' + esc(r.day) + (r.note ? " · " + esc(r.note) : "") + '</span></div>' +
    '<div class="matches">' + r.matches.map(matchCard).join("") + '</div>' +
    (r.halaqa ? '<p class="halaqa">' + esc(r.halaqa) + '</p>' : '') + '</div>';
}).join("") : '';
if(!earlier.length) el("earlierSection").hidden = true;

// sponsors
el("sponsorList").innerHTML = SPONSORS.map(function(s){
  return '<li><img src="' + esc(s.logo) + '" alt="' + esc(s.name) + '" loading="lazy"></li>';
}).join("");
if(!SPONSORS.length) el("sponsors").hidden = true;

// squads
el("rosters").innerHTML = ROSTERS.map(function(t){
  return '<article class="squad"><h3>' + esc(t.team) + '<span>' + t.players.length + '</span></h3>' +
    '<ol>' + t.players.map(function(p){ return '<li>' + esc(p) + '</li>'; }).join("") + '</ol></article>';
}).join("");

// official rules
el("rules").innerHTML = RULES.map(function(g){
  return '<article class="rulecard' + (g.wide ? " wide" : "") + '"><h3>' + esc(g.title) + '</h3><dl>' +
    g.items.map(function(it){ return '<div><dt>' + esc(it[0]) + '</dt><dd>' + esc(it[1]) + '</dd></div>'; }).join("") +
    '</dl></article>';
}).join("");
