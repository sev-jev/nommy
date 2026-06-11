// cache-bust: 20260611_130718
import React, { useState, useEffect, useCallback, useRef } from "react";
import "./App.css";

// ─── Constants ───────────────────────────────────────────────────────────────
const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_NAMES = { "♠": "Spades", "♥": "Hearts", "♦": "Diamonds", "♣": "Clubs" };
const RANKS = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
const RANK_VALUES = Object.fromEntries(RANKS.map((r,i) => [r, i]));
const ROUND_SEQUENCE = [7,6,5,4,3,2,1,1,2,3,4,5,6,7];
const RED_SUITS = ["♥","♦"];

// ─── Deck Helpers ─────────────────────────────────────────────────────────────
function buildDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank });
  return deck;
}
function shuffle(deck) {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}
function cardValue(card, trumpSuit, leadSuit) {
  const isTrump = card.suit === trumpSuit;
  const isLead = card.suit === leadSuit;
  if (isTrump) return 1000 + RANK_VALUES[card.rank];
  if (isLead) return 100 + RANK_VALUES[card.rank];
  return RANK_VALUES[card.rank];
}
function trickWinner(trick, trumpSuit) {
  let best = trick[0];
  for (const t of trick.slice(1)) {
    if (cardValue(t.card, trumpSuit, trick[0].card.suit) >
        cardValue(best.card, trumpSuit, trick[0].card.suit)) best = t;
  }
  return best.playerIndex;
}
function scoreRound(bid, won) {
  if (bid !== won) return 0;
  return 10 + bid;
}

// ─── AI Logic ─────────────────────────────────────────────────────────────────
function aiBid(hand, trumpSuit, existingBids, cardsDealt, isDealer) {
  let estimate = 0;
  for (const card of hand) {
    if (card.suit === trumpSuit && RANK_VALUES[card.rank] >= RANK_VALUES["Q"]) estimate++;
    else if (card.rank === "A") estimate++;
    else if (card.rank === "K" && hand.filter(c => c.suit === card.suit).length <= 2) estimate++;
  }
  estimate = Math.min(estimate, cardsDealt);
  if (isDealer) {
    const total = existingBids.reduce((a,b) => a+b, 0);
    if (total + estimate === cardsDealt) {
      estimate = estimate === 0 ? 1 : estimate - 1;
      if (total + estimate === cardsDealt) estimate = estimate === cardsDealt ? estimate - 1 : estimate + 1;
    }
    estimate = Math.max(0, Math.min(estimate, cardsDealt));
  }
  return estimate;
}
function aiPlayCard(hand, trick, trumpSuit, trickTarget, tricksWon) {
  const leadSuit = trick.length > 0 ? trick[0].card.suit : null;
  const followSuit = leadSuit ? hand.filter(c => c.suit === leadSuit) : [];
  const playable = followSuit.length > 0 ? followSuit : hand;
  const needMore = trickTarget > tricksWon;

  if (trick.length === 0) {
    // Leading: play highest trump if needs win, else highest card
    const trumps = hand.filter(c => c.suit === trumpSuit).sort((a,b) => RANK_VALUES[b.rank]-RANK_VALUES[a.rank]);
    if (needMore && trumps.length > 0) return trumps[0];
    const sorted = [...hand].sort((a,b) => RANK_VALUES[b.rank]-RANK_VALUES[a.rank]);
    return needMore ? sorted[0] : sorted[sorted.length-1];
  }

  // Calculate current winner
  const currentWinnerVal = Math.max(...trick.map(t => cardValue(t.card, trumpSuit, leadSuit)));
  const canWin = playable.filter(c => cardValue(c, trumpSuit, leadSuit) > currentWinnerVal);
  const cannotWin = playable.filter(c => cardValue(c, trumpSuit, leadSuit) <= currentWinnerVal);

  if (needMore && canWin.length > 0) {
    // Play lowest winning card
    return canWin.sort((a,b) => cardValue(a, trumpSuit, leadSuit)-cardValue(b, trumpSuit, leadSuit))[0];
  }
  // Dump lowest value card
  return playable.sort((a,b) => cardValue(a, trumpSuit, leadSuit)-cardValue(b, trumpSuit, leadSuit))[0];
}

// ─── Card Component ───────────────────────────────────────────────────────────
function Card({ card, onClick, selected, playable, faceDown, small }) {
  if (!card) return null;
  const isRed = RED_SUITS.includes(card.suit);
  const cls = [
    "card",
    isRed ? "red" : "black",
    selected ? "selected" : "",
    playable ? "playable" : "",
    onClick ? "clickable" : "",
    faceDown ? "face-down" : "",
    small ? "small" : "",
  ].filter(Boolean).join(" ");

  if (faceDown) return <div className={cls}><div className="card-back-pattern" /></div>;

  return (
    <div className={cls} onClick={onClick}>
      <div className="card-corner top-left">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit">{card.suit}</span>
      </div>
      <div className="card-center">{card.suit}</div>
      <div className="card-corner bottom-right">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit">{card.suit}</span>
      </div>
    </div>
  );
}

// ─── Scoreboard ───────────────────────────────────────────────────────────────
function Scoreboard({ players, roundHistory, currentRound }) {
  return (
    <div className="scoreboard">
      <h3 className="scoreboard-title">Scoreboard</h3>
      <div className="score-table-wrap">
        <table className="score-table">
          <thead>
            <tr>
              <th>Player</th>
              {ROUND_SEQUENCE.slice(0, currentRound + 1).map((cards, i) => (
                <th key={i} className={i === currentRound ? "current-round" : ""}>{cards}▲</th>
              ))}
              <th className="total-col">Total</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p, pi) => {
              let total = 0;
              return (
                <tr key={pi}>
                  <td className="player-name-cell">{p.name}</td>
                  {ROUND_SEQUENCE.slice(0, currentRound + 1).map((_, ri) => {
                    const h = roundHistory[ri]?.[pi];
                    if (!h) return <td key={ri} className="score-cell empty">—</td>;
                    const pts = scoreRound(h.bid, h.won);
                    total += pts;
                    return (
                      <td key={ri} className={`score-cell ${pts > 0 ? "scored" : "zeroed"}`}>
                        <span className="bid-display">{h.bid}</span>
                        <span className="won-display">{pts > 0 ? `+${pts}` : "✗"}</span>
                      </td>
                    );
                  })}
                  <td className="total-cell">{total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Setup Screen ─────────────────────────────────────────────────────────────
function SetupScreen({ onStart }) {
  const [numPlayers, setNumPlayers] = useState(4);
  const [bidTimer, setBidTimer] = useState(10);
  const [players, setPlayers] = useState(
    Array.from({length:7}, (_,i) => ({ name: `Player ${i+1}`, isAI: i > 0 }))
  );

  const updatePlayer = (i, key, val) => {
    setPlayers(prev => prev.map((p,pi) => pi===i ? {...p,[key]:val} : p));
  };

  const humanCount = players.slice(0, numPlayers).filter(p => !p.isAI).length;
  const aiCount = numPlayers - humanCount;

  const timerLabels = {5:"Fast",7:"Brisk",10:"Normal",12:"Relaxed",15:"Casual"};

  return (
    <div className="setup-screen">


      <div className="setup-card">

        {/* ── Logo ── */}
        <div className="logo-wrap">

          <h1 className="game-title">NOMMY</h1>
          <p className="game-subtitle">The Trick-Taking Bidding Game</p>

        </div>

        {/* ── Number of Players ── */}
        <div className="setup-section">
          <div className="section-header">
            <span className="setup-label">👥 Number of Players</span>
            <span className="section-badge">{numPlayers} Players</span>
          </div>
          <div className="count-grid">
            {[2,3,4,5,6,7].map(n => (
              <button key={n} className={`count-tile ${numPlayers===n?"active":""}`} onClick={() => setNumPlayers(n)}>
                <span className="ct-num">{n}</span>
                <span className="ct-sub">{n===2?"Duel":n===7?"Full Table":"Players"}</span>
                {numPlayers===n && <span className="ct-check">✓</span>}
              </button>
            ))}
          </div>
        </div>

        {/* ── Bid Timer ── */}
        <div className="setup-section">
          <div className="section-header">
            <span className="setup-label">⏱ Bid Timer</span>
            <span className="section-badge">{bidTimer}s — {timerLabels[bidTimer]}</span>
          </div>
          <div className="timer-grid">
            {[5,7,10,12,15].map(n => (
              <button key={n} className={`timer-tile ${bidTimer===n?"active":""}`} onClick={() => setBidTimer(n)}>
                <span className="tt-num">{n}s</span>
                <span className="tt-sub">{timerLabels[n]}</span>
                {bidTimer===n && <span className="tt-check">✓</span>}
              </button>
            ))}
          </div>
        </div>

        {/* ── Players ── */}
        <div className="setup-section">
          <div className="section-header">
            <span className="setup-label">🎴 Players</span>
            <div className="player-summary">
              <span className="ps-human">👤 {humanCount} Human</span>
              {aiCount > 0 && <span className="ps-ai">🤖 {aiCount} AI</span>}
            </div>
          </div>
          <div className="player-list">
            {Array.from({length:numPlayers},(_,i) => (
              <div key={i} className={`player-row ${players[i].isAI?"is-ai":"is-human"}`}>
                <div className="seat-num">{i+1}</div>
                <div className="player-row-mid">
                  <input
                    className="player-name-input"
                    value={players[i].name}
                    onChange={e => updatePlayer(i,"name",e.target.value)}
                    placeholder={`Player ${i+1}`}
                  />
                  <span className="player-type-label">{players[i].isAI ? "🤖 AI Player" : "👤 Human Player"}</span>
                </div>
                <div className="type-toggle">
                  <button
                    className={`type-btn ${!players[i].isAI?"type-human-active":""}`}
                    onClick={() => updatePlayer(i,"isAI",false)}
                  >Human</button>
                  <button
                    className={`type-btn ${players[i].isAI?"type-ai-active":""}`}
                    onClick={() => updatePlayer(i,"isAI",true)}
                  >AI</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button className="start-btn" onClick={() => onStart(players.slice(0,numPlayers), bidTimer)}>
          Deal First Hand →
        </button>
        <p className="setup-footer">{ROUND_SEQUENCE.length} rounds · Ace high · Trump suit wins</p>
      </div>
    </div>
  );
}

// ─── Main Game ────────────────────────────────────────────────────────────────
export default function NommyGame() {
  const [screen, setScreen] = useState("setup"); // setup | game | end
  const [players, setPlayers] = useState([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [hands, setHands] = useState([]);
  const [trumpCard, setTrumpCard] = useState(null);
  const [bids, setBids] = useState([]);
  const [bidInput, setBidInput] = useState("");
  const [biddingPlayer, setBiddingPlayer] = useState(0);
  const [phase, setPhase] = useState("bidding"); // bidding | playing | roundEnd
  const [trick, setTrick] = useState([]);
  const [tricksWon, setTricksWon] = useState([]);
  const [tricksPlayed, setTricksPlayed] = useState(0);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [dealerIndex, setDealerIndex] = useState(0);
  const [roundHistory, setRoundHistory] = useState([]);
  const [selectedCard, setSelectedCard] = useState(null);
  const [lastTrick, setLastTrick] = useState(null);
  const [displayedTrick, setDisplayedTrick] = useState(null); // shown for 3s after trick completes
  const [trickLeader, setTrickLeader] = useState(0); // who led the current trick
  const trickDisplayRef = useRef(null);
  const [message, setMessage] = useState("");
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [bidTimeLimit, setBidTimeLimit] = useState(10);
  const [bidTimeLeft, setBidTimeLeft] = useState(null);
  const bidCountdownRef = useRef(null);
  const aiTimerRef = useRef(null);

  const cardsDealt = ROUND_SEQUENCE[roundIndex];
  const numPlayers = players.length;
  const trumpSuit = trumpCard?.suit;
  const humanPlayerIndex = players.findIndex(p => !p.isAI);

  // Deal a round
  const dealRound = useCallback((pls, rIdx, dealer) => {
    const cards = ROUND_SEQUENCE[rIdx];
    const deck = shuffle(buildDeck());
    const newHands = Array.from({length: pls.length}, (_, i) =>
      deck.slice(i * cards, (i+1) * cards)
    );
    const trump = deck[pls.length * cards] || deck[0];
    setHands(newHands);
    setTrumpCard(trump);
    setBids([]);
    setBidInput("");
    setTrick([]);
    setTricksWon(Array(pls.length).fill(0));
    setTricksPlayed(0);
    setLastTrick(null);
    setSelectedCard(null);
    setTrickLeader((dealer + 1) % pls.length);
    setPhase("bidding");
    const firstBidder = (dealer + 1) % pls.length;
    setBiddingPlayer(firstBidder);
    setMessage(`Round ${rIdx+1} of ${ROUND_SEQUENCE.length} — ${cards} cards dealt. Trump: ${trump.suit}`);
  }, []);

  const startGame = (pls, bidTimer) => {
    setPlayers(pls);
    setRoundIndex(0);
    setDealerIndex(0);
    setRoundHistory([]);
    setBidTimeLimit(bidTimer);
    setScreen("game");
    dealRound(pls, 0, 0);
  };

  // ── Bidding ──
  const submitBid = useCallback((bid, pls, bidsArr, biddingP, dealer) => {
    const newBids = [...bidsArr, { playerIndex: biddingP, bid }];
    const isLast = newBids.length === pls.length;
    const nextBidder = (biddingP + 1) % pls.length;

    setBids(newBids);
    setBidInput("");

    if (isLast) {
      setPhase("playing");
      const firstPlayer = (dealer + 1) % pls.length;
      setCurrentPlayer(firstPlayer);
      setTrickLeader(firstPlayer);
      setMessage(`Bidding done! ${pls[firstPlayer].name} leads first trick.`);
    } else {
      setBiddingPlayer(nextBidder);
      setMessage(`${pls[nextBidder].name}'s turn to bid.`);
    }
  }, []);

  const isValidBid = (bid, existingBids, cardsDealt, isDealer) => {
    if (bid < 0 || bid > cardsDealt) return false;
    if (isDealer) {
      const total = existingBids.reduce((a,b) => a + b.bid, 0);
      if (total + bid === cardsDealt) return false;
    }
    return true;
  };

  const handleHumanBid = () => {
    const bid = parseInt(bidInput, 10);
    if (isNaN(bid)) return;
    const isDealer = biddingPlayer === dealerIndex;
    if (!isValidBid(bid, bids, cardsDealt, isDealer)) {
      const total = bids.reduce((a,b) => a+b.bid, 0);
      if (isDealer && total + bid === cardsDealt) {
        setMessage(`❌ Dealer can't make the total equal ${cardsDealt}. Choose a different number.`);
      } else {
        setMessage(`❌ Bid must be between 0 and ${cardsDealt}.`);
      }
      return;
    }
    submitBid(bid, players, bids, biddingPlayer, dealerIndex);
  };

  // ── Playing ──
  // Always reads fresh state from stateRef to avoid stale closure bugs
  const handlePlayCard = useCallback((cardIdx) => {
    const s = stateRef.current;
    const { players: pls, hands: hnds, trick: trk, tricksWon: tWon,
            tricksPlayed: tPlayed, currentPlayer: curPlayer, dealerIndex: dealer,
            roundIndex: rIdx, roundHistory: hist, trumpSuit: trump,
            cardsDealt: numCards, bids: currentBids } = s;

    const hand = hnds[curPlayer];
    if (!hand || !hand[cardIdx]) return;
    const card = hand[cardIdx];
    const leadSuit = trk.length > 0 ? trk[0].card.suit : null;

    // Validate follow suit
    if (leadSuit) {
      const hasSuit = hand.some(c => c.suit === leadSuit);
      if (hasSuit && card.suit !== leadSuit) {
        setMessage(`❌ You must follow suit (${SUIT_NAMES[leadSuit]}) if you can!`);
        return;
      }
    }

    const newHand = hand.filter((_, i) => i !== cardIdx);
    const newHands = hnds.map((h, i) => i === curPlayer ? newHand : h);
    const newTrick = [...trk, { playerIndex: curPlayer, card }];
    setHands(newHands);
    setSelectedCard(null);

    // If this is the first card of the trick, record who led
    const leader = trk.length === 0 ? curPlayer : s.trickLeader;
    if (trk.length === 0) setTrickLeader(curPlayer);

    if (newTrick.length === pls.length) {
      const winnerIdx = trickWinner(newTrick, trump);
      const newTricksWon = tWon.map((t, i) => i === winnerIdx ? t + 1 : t);
      const newTricksPlayed = tPlayed + 1;

      setDisplayedTrick({ trick: newTrick, winner: winnerIdx });
      setTrick([]);
      setMessage(`${pls[winnerIdx].name} wins this trick!`);

      clearTimeout(trickDisplayRef.current);
      trickDisplayRef.current = setTimeout(() => {
        setDisplayedTrick(null);
        setLastTrick({ trick: newTrick, winner: winnerIdx });
        setTricksWon(newTricksWon);
        setTricksPlayed(newTricksPlayed);
        setTrickLeader(winnerIdx);

        if (newTricksPlayed === numCards) {
          const roundResult = pls.map((_, pi) => {
            const bidObj = currentBids.find(b => b.playerIndex === pi);
            return { bid: bidObj?.bid ?? 0, won: newTricksWon[pi] };
          });
          const newHistory = [...hist, roundResult];
          setRoundHistory(newHistory);
          setPhase("roundEnd");
          const nextRound = rIdx + 1;
          if (nextRound >= ROUND_SEQUENCE.length) {
            setScreen("end");
          } else {
            setMessage(`Round over! Next dealer: ${pls[(dealer + 1) % pls.length].name}`);
          }
        } else {
          setCurrentPlayer(winnerIdx);
          setMessage(`${pls[winnerIdx].name} leads next trick.`);
        }
      }, 3000);
    } else {
      // Next player in order from the trick leader
      const next = (leader + newTrick.length) % pls.length;
      setCurrentPlayer(next);
      setTrick(newTrick);
      setMessage(`${pls[next].name}'s turn to play.`);
    }
  }, []);

  const nextRound = () => {
    const nextDealer = (dealerIndex + 1) % numPlayers;
    const nextRound = roundIndex + 1;
    setDealerIndex(nextDealer);
    setRoundIndex(nextRound);
    dealRound(players, nextRound, nextDealer);
  };

  // ── State ref — always holds latest values for use inside timeouts ──
  const stateRef = useRef({});
  stateRef.current = { phase, biddingPlayer, currentPlayer, players, hands, trick,
    tricksWon, tricksPlayed, bids, roundHistory, dealerIndex, trumpSuit, cardsDealt, roundIndex, displayedTrick, trickLeader };

  const aiBidTimerRef = useRef(null);
  const aiPlayTimerRef = useRef(null);

  // ── AI Bidding — fires when biddingPlayer changes and it's an AI ──
  useEffect(() => {
    if (screen !== "game" || phase !== "bidding") return;
    if (!players[biddingPlayer]?.isAI) return;
    clearTimeout(aiBidTimerRef.current);
    aiBidTimerRef.current = setTimeout(() => {
      const s = stateRef.current;
      if (s.phase !== "bidding" || !s.players[s.biddingPlayer]?.isAI) return;
      const isDealer = s.biddingPlayer === s.dealerIndex;
      const existingBids = s.bids.map(b => b.bid);
      const bid = aiBid(s.hands[s.biddingPlayer], s.trumpSuit, existingBids, s.cardsDealt, isDealer);
      submitBid(bid, s.players, s.bids, s.biddingPlayer, s.dealerIndex);
    }, 700);
    return () => clearTimeout(aiBidTimerRef.current);
  }, [phase, biddingPlayer, screen]);

  // ── AI Playing — fires when currentPlayer changes, is AI, and no trick is displaying ──
  useEffect(() => {
    if (screen !== "game" || phase !== "playing") return;
    if (players[currentPlayer]?.isAI !== true) return;
    if (displayedTrick) return; // wait for display to finish
    clearTimeout(aiPlayTimerRef.current);
    aiPlayTimerRef.current = setTimeout(() => {
      const s = stateRef.current;
      if (s.phase !== "playing") return;
      if (!s.players[s.currentPlayer]?.isAI) return;
      if (s.displayedTrick) return;
      const bidObj = s.bids.find(b => b.playerIndex === s.currentPlayer);
      const target = bidObj?.bid ?? 0;
      const won = s.tricksWon[s.currentPlayer];
      const card = aiPlayCard(s.hands[s.currentPlayer], s.trick, s.trumpSuit, target, won);
      const cardIdx = s.hands[s.currentPlayer].findIndex(c => c === card);
      handlePlayCard(cardIdx);
    }, 800);
    return () => clearTimeout(aiPlayTimerRef.current);
  }, [phase, currentPlayer, screen, displayedTrick]);

  // ── Bid Countdown Timer ──
  useEffect(() => {
    clearInterval(bidCountdownRef.current);
    if (phase !== "bidding" || screen !== "game") { setBidTimeLeft(null); return; }
    const humanIdx = players.findIndex(p => !p.isAI);
    if (biddingPlayer !== humanIdx) { setBidTimeLeft(null); return; }

    setBidTimeLeft(bidTimeLimit);
    bidCountdownRef.current = setInterval(() => {
      setBidTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(bidCountdownRef.current);
          // Auto-bid 0 when time runs out
          const s = stateRef.current;
          const isDealer = s.biddingPlayer === s.dealerIndex;
          const total = s.bids.reduce((a,b) => a+b.bid, 0);
          const autoBid = isDealer && total === s.cardsDealt ? 1 : 0;
          submitBid(autoBid, s.players, s.bids, s.biddingPlayer, s.dealerIndex);
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(bidCountdownRef.current);
  }, [phase, biddingPlayer, screen]);

  // ── Render ──
  if (screen === "setup") return <SetupScreen onStart={startGame} />;

  const humanIdx = players.findIndex(p => !p.isAI);
  const isHumanTurn = phase === "playing" && !players[currentPlayer]?.isAI;
  const isHumanBidding = phase === "bidding" && players[biddingPlayer] && !players[biddingPlayer].isAI;
  const activeHumanIdx = isHumanTurn ? currentPlayer : humanIdx;

  // Compute totals for end screen
  if (screen === "end") {
    const totals = players.map((p, pi) => ({
      name: p.name,
      total: roundHistory.reduce((sum, rnd) => {
        const h = rnd[pi];
        return sum + (h ? scoreRound(h.bid, h.won) : 0);
      }, 0)
    })).sort((a,b) => b.total - a.total);

    return (
      <div className="end-screen">
        <div className="end-card">
          <h1 className="end-title">Game Over!</h1>
          <div className="podium">
            {totals.map((p, i) => (
              <div key={i} className={`podium-row ${i===0?"winner":""}`}>
                <span className="podium-pos">{i===0?"🏆":i===1?"🥈":"🥉"} #{i+1}</span>
                <span className="podium-name">{p.name}</span>
                <span className="podium-score">{p.total} pts</span>
              </div>
            ))}
          </div>
          <Scoreboard players={players} roundHistory={roundHistory} currentRound={roundHistory.length - 1} />
          <button className="start-btn" onClick={() => setScreen("setup")}>Play Again</button>
        </div>
      </div>
    );
  }

  const bidForPlayer = (pi) => bids.find(b => b.playerIndex === pi);

  // Place players around an ellipse. Human (or player 0) always at bottom.
  const getPlayerPos = (pi, total) => {
    const anchor = humanIdx >= 0 ? humanIdx : 0;
    const adjusted = (pi - anchor + total) % total;
    const angle = Math.PI / 2 + (2 * Math.PI * adjusted) / total;
    const rx = 40, ry = 34, cx = 50, cy = 48;
    return {
      left: `${cx + rx * Math.cos(angle)}%`,
      top:  `${cy - ry * Math.sin(angle)}%`,
    };
  };

  const activeTrick    = displayedTrick ? displayedTrick.trick : trick;
  const trickWinnerIdx = displayedTrick ? displayedTrick.winner : null;

  return (
    <div className="game-screen">

      {/* ── Top bar ── */}
      <div className="top-bar">
        <div className="tb-left">
          <span className="tb-title">NOMMY</span>
          <span className="tb-pill">Round {roundIndex+1} / {ROUND_SEQUENCE.length}</span>
          <span className="tb-pill">{cardsDealt} cards</span>
        </div>
        <div className="tb-center">
          {trumpCard && (
            <div className="trump-badge">
              <span className="trump-label">TRUMP</span>
              <span className={`trump-suit ${RED_SUITS.includes(trumpCard.suit) ? "red" : "black"}`}>
                {trumpCard.suit}
              </span>
            </div>
          )}
        </div>
        <div className="tb-right">
          <button className="tb-icon-btn" onClick={() => setShowScoreboard(s => !s)}>
            {showScoreboard ? "✕" : "📊"}
          </button>
        </div>
      </div>

      {/* ── Scoreboard slide-down ── */}
      {showScoreboard && (
        <div className="score-overlay">
          <Scoreboard players={players} roundHistory={roundHistory} currentRound={roundIndex} />
        </div>
      )}

      {/* ── Status bar ── */}
      <div className="status-bar">{message}</div>

      {/* ══════════════ TABLE ══════════════ */}
      <div className="table-wrap">
        <div className="table-felt">
          <div className="table-inner-ring" />

          {/* ── Centre area ── */}
          <div className="table-centre">

            {/* Bidding phase: show who's bidding + timer */}
            {phase === "bidding" && (
              <div className="centre-bid-status">
                {bidTimeLeft !== null ? (
                  <>
                    <div className="ctimer-wrap">
                      <svg viewBox="0 0 56 56" className="ctimer-svg">
                        <circle cx="28" cy="28" r="24" className="ctimer-track" />
                        <circle cx="28" cy="28" r="24"
                          className={`ctimer-fill ${bidTimeLeft <= 3 ? "urgent" : ""}`}
                          strokeDasharray={`${(bidTimeLeft / bidTimeLimit) * 150.8} 150.8`} />
                      </svg>
                      <span className={`ctimer-num ${bidTimeLeft <= 3 ? "urgent" : ""}`}>{bidTimeLeft}</span>
                    </div>
                    <div className="centre-label">{players[biddingPlayer]?.name}</div>
                    <div className="centre-sublabel">Place your bid</div>
                  </>
                ) : (
                  <>
                    <div className="centre-thinking">🤖</div>
                    <div className="centre-label">{players[biddingPlayer]?.name}</div>
                    <div className="centre-sublabel">thinking…</div>
                  </>
                )}
              </div>
            )}

            {/* Playing phase: idle */}
            {phase === "playing" && activeTrick.length === 0 && !displayedTrick && (
              <div className="centre-idle">
                {lastTrick
                  ? <><div className="centre-won-by">Last trick</div><div className="centre-won-name">{players[lastTrick.winner]?.name}</div></>
                  : <div className="centre-suits">♠ ♥<br/>♦ ♣</div>
                }
              </div>
            )}

            {/* Trick cards */}
            {(activeTrick.length > 0 || displayedTrick) && (
              <div className="centre-trick-area">
                {displayedTrick && (
                  <div className="trick-won-banner">🏆 {players[displayedTrick.winner]?.name} wins!</div>
                )}
                <div className="trick-grid">
                  {activeTrick.map((t, i) => (
                    <div key={i} className={`trick-card-slot ${t.playerIndex === trickWinnerIdx ? "winning" : ""}`}>
                      <Card card={t.card} small />
                      <span className="trick-card-player">{players[t.playerIndex]?.name?.split(" ")[0]}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── Seats around the table ── */}
          {players.map((p, pi) => {
            const pos     = getPlayerPos(pi, numPlayers);
            const bidObj  = bidForPlayer(pi);
            const isActive  = phase === "bidding" ? biddingPlayer === pi : currentPlayer === pi;
            const isDealer  = dealerIndex === pi;
            const isMe      = pi === humanIdx;
            const score = roundHistory.reduce((sum, rnd) => {
              const h = rnd?.[pi]; return sum + (h ? scoreRound(h.bid, h.won) : 0);
            }, 0);
            return (
              <div key={pi}
                className={`seat ${isActive ? "seat-active" : ""} ${isMe ? "seat-me" : ""} ${isDealer ? "seat-dealer" : ""}`}
                style={{ left: pos.left, top: pos.top }}>
                <div className="seat-icon">{isMe ? "👤" : p.isAI ? "🤖" : "👤"}</div>
                <div className="seat-name">{p.name}{isDealer ? " 🃏" : ""}</div>
                <div className="seat-info">
                  {bidObj !== undefined
                    ? <span className="seat-bid">Bid: <b>{bidObj.bid}</b></span>
                    : <span className="seat-bid dim">bidding…</span>}
                  {phase !== "bidding" &&
                    <span className="seat-won">Won: <b>{tricksWon[pi]}</b></span>}
                </div>
                <div className="seat-score">{score} pts</div>
              </div>
            );
          })}
        </div>
      </div>
      {/* ══════════════ END TABLE ══════════════ */}

      {/* ── Bidding panel (human's turn) ── */}
      {phase === "bidding" && isHumanBidding && (
        <div className="bottom-panel">
          <div className="bp-header">
            <span className="bp-title">Your Bid</span>
            {biddingPlayer === dealerIndex && (
              <span className="bp-dealer-tag">You are Dealer</span>
            )}
            {biddingPlayer === dealerIndex && (() => {
              const total = bids.reduce((a, b) => a + b.bid, 0);
              const forbidden = cardsDealt - total;
              return forbidden >= 0 && forbidden <= cardsDealt
                ? <span className="bp-forbidden">Cannot bid {forbidden}</span>
                : null;
            })()}
          </div>
          <div className="bid-grid">
            {Array.from({ length: cardsDealt + 1 }, (_, i) => {
              const isLastBidder  = biddingPlayer === dealerIndex;
              const currentTotal  = bids.reduce((a, b) => a + b.bid, 0);
              const forbidden     = isLastBidder && currentTotal + i === cardsDealt;
              return (
                <button key={i}
                  className={`bid-tile ${forbidden ? "forbidden" : ""}`}
                  disabled={forbidden}
                  onClick={() => { if (!forbidden) submitBid(i, players, bids, biddingPlayer, dealerIndex); }}>
                  {i}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Human hand ── */}
      {humanIdx >= 0 && (
        <div className="hand-panel">
          <div className="hand-header">
            <span className="hand-title">Your Hand</span>
            {isHumanTurn
              ? <span className="your-turn-tag">▶ YOUR TURN</span>
              : <span className="waiting-tag">Waiting…</span>}
          </div>
          <div className="hand-cards">
            {(() => {
              const myHand = hands[activeHumanIdx] || [];
              // Sort by suit then rank, keeping original indices
              const indexed = myHand.map((card, origIdx) => ({ card, origIdx }));
              indexed.sort((a, b) => {
                const si = SUITS.indexOf(a.card.suit) - SUITS.indexOf(b.card.suit);
                return si !== 0 ? si : RANK_VALUES[a.card.rank] - RANK_VALUES[b.card.rank];
              });
              const leadSuit = trick.length > 0 ? trick[0].card.suit : null;
              const hasSuit  = leadSuit && myHand.some(c => c.suit === leadSuit);
              return indexed.map(({ card, origIdx }) => {
                const mustFollow = hasSuit && card.suit !== leadSuit;
                const canPlay    = isHumanTurn && !mustFollow && !displayedTrick;
                return (
                  <Card key={origIdx} card={card}
                    onClick={canPlay ? () => {
                      if (selectedCard === origIdx) {
                        handlePlayCard(origIdx);
                      } else { setSelectedCard(origIdx); }
                    } : undefined}
                    selected={selectedCard === origIdx}
                    playable={canPlay}
                  />
                );
              });
            })()}
          </div>
          {isHumanTurn && selectedCard !== null && (
            <button className="play-confirm-btn"
              onClick={() => handlePlayCard(selectedCard)}>
              Play Card ▶
            </button>
          )}
        </div>
      )}

      {/* ── Round end overlay ── */}
      {phase === "roundEnd" && (
        <div className="overlay-bg">
          <div className="overlay-card">
            <div className="overlay-title">Round {roundIndex + 1} Complete</div>
            <div className="round-results">
              {players.map((p, pi) => {
                const rnd = roundHistory[roundIndex];
                if (!rnd) return null;
                const { bid, won } = rnd[pi];
                const pts = scoreRound(bid, won);
                return (
                  <div key={pi} className={`rr-row ${pts > 0 ? "hit" : "miss"}`}>
                    <span className="rr-name">{p.name}</span>
                    <span className="rr-detail">Bid {bid} · Won {won}</span>
                    <span className="rr-pts">{pts > 0 ? `+${pts}` : "0"}</span>
                  </div>
                );
              })}
            </div>
            {roundIndex + 1 < ROUND_SEQUENCE.length
              ? <button className="start-btn" onClick={nextRound}>Next Round →</button>
              : <button className="start-btn" onClick={() => setScreen("end")}>Final Results →</button>}
          </div>
        </div>
      )}

      {/* styles in nommy.css */}
    </div>
  );
}
