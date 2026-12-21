// 初戦だけ不戦勝を置き、以降は隣り合う試合の勝者どうしを組み合わせる。
export function draw(entries) {
  const players = entries.map(({ name, left }) => ({ name: name.trim(), left }))
  if (players.length < 2 || players.length > 8 ||
      players.some(p => !p.name || p.name.length > 8) ||
      new Set(players.map(p => p.name)).size !== players.length) return
  for (let i = players.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[players[i], players[j]] = [players[j], players[i]]
  }

  const rounds = []
  for (let size = 2 ** Math.ceil(Math.log2(players.length)); size >= 2; size /= 2) {
    const round = []
    for (let i = 0; i < size / 2; i++) {
      const pair = rounds.length ? [] : [players[i], players[i + size / 2]]
      round.push({ pair })
    }
    rounds.push(round)
  }
  for (const match of rounds[0]) {
    if (!match.pair[1]) advance(rounds, match, 0)
  }
  return rounds
}

export function advance(rounds, match, slot) {
  if (match.winner) return
  match.winner = match.pair[slot]
  const round = rounds.findIndex(row => row.includes(match))
  const index = rounds[round].indexOf(match)
  if (rounds[round + 1]) rounds[round + 1][Math.floor(index / 2)].pair[index % 2] = match.winner
}
