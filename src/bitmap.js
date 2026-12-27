// Pixel art as text: each letter is a pixel, and `colours` says what each letter paints.
export function bitmap(rows, colours) {
  const runs = {};
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const key = row[x], start = x;
      if (!colours[key]) continue;
      while (row[x + 1] === key) x++;
      runs[key] = (runs[key] || '') + `M${start} ${y}h${x - start + 1}v1H${start}z`;
    }
  });
  return Object.entries(runs).map(([key, d]) => `<path fill="${colours[key]}" d="${d}"/>`).join('');
}
