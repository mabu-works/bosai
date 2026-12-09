// ==========================================
// 🏞️ 河川マスターの整形
// 河川マスターから河川ごとの集計行を作る。
// ==========================================

function riverRowsOf(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const rec = data;
  const rivers = rec.rivers && typeof rec.rivers === "object" && !Array.isArray(rec.rivers) ? rec.rivers : rec;
  const rows = [];
  for (const [name, entry] of Object.entries(rivers)) {
    if (!entry || typeof entry !== "object") continue;
    const lines = entry.lines;
    if (!Array.isArray(lines)) continue;
    let pointCount = 0;
    for (const line of lines) {
      if (Array.isArray(line)) pointCount += line.length;
    }
    rows.push({ name, lineCount: lines.length, pointCount });
  }
  return rows;
}
export { riverRowsOf };
