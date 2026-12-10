# TELLBREAK

**Four locks. Twelve numbers. One traitor.**

TELLBREAK is a cooperative deduction game that becomes a social bluffing game when the crew grows to four or more. Your team has six rounds to uncover the genuine number assigned to each of four locks. Each operative gets a private hand of six unique values from 1–12 and one private clue; a number can appear in more than one player’s hand. Public clues are shared.

## How to play

1. **Gather a crew.** Play with 2–6 people. In a 2–3 player game, everyone is on the crew. In a 4–6 player game, one player is secretly the Mole.
2. **Read your briefing.** Study your own numbers and private clue. Public clues are visible to everyone. Share what you know with the team; other players cannot see your private hand or clue.
3. **Talk it through.** The crew has 30 seconds to compare clues, consider possible lock assignments, and decide whom to trust. In Mole games, the Mole can bluff, use one hidden-identity Jam to cut up to 10 seconds, or try to steer the team wrong.
4. **Choose in secret.** In Secret Choice, each active player submits one attempt—one of their own numbers against an unopened lock—or passes. Choices stay hidden until everyone submits or time expires.
5. **Watch the reveal.** Correct attempts open locks. Every wrong attempt raises the alarm, even when several players target the same lock. Opened locks cannot be attempted again.
6. **Repeat until the end.** After the result, the next round begins unless the match has ended. The complete solution, roles, hands, clues, and action history are revealed after the match.

## Winning

The crew wins by opening all four locks. In a Mole game, the Mole wins if the alarm reaches 3 or six rounds end before all locks are open. If all four locks open in the same reveal that raises the alarm to 3, the crew wins. In a cooperative game, reaching the alarm limit or the six-round limit ends in a crew failure.

In Mole games, the team has one accusation for the whole match. The accused cannot vote; a strict majority of the other players must identify the Mole. A correct vote makes the Mole an observer, but they remain on the opposing side for scoring. A failed accusation raises the alarm.


## Project and deployment

TELLBREAK uses React/Vite for the browser client and Node.js/Express/Socket.IO for the authoritative game backend. The frontend and backend are independently installed and deployed: frontend from `frontend/` to Vercel, backend from `backend/` to Render. Room creation and permitted state retrieval use the HTTP API; real-time play uses Socket.IO. See [local development](LOCAL_DEV.md), [development notes](DEVELOPMENT.md), [deployment instructions](DEPLOYMENT.md), and the [engineering report](ENGINEERING_REPORT.md). The running app includes a first-time-player **How to Play** page.
